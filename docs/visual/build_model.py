"""Builds docs/visual/cyberos-sdd.json, the umlimator model of what exists in CyberOS SDD today."""
import json, sys, os

nodes, edges, views = [], [], []
_e = [0]


def N(id, label, kind=None, sub=None, **kw):
    n = {"id": id, "label": label}
    if kind: n["kind"] = kind
    if sub: n["sub"] = sub
    n.update(kw)
    nodes.append(n)
    return id


def E(a, b, label=None, kind=None, **kw):
    _e[0] += 1
    e = {"id": f"e{_e[0]}", "from": a, "to": b}
    if label: e["label"] = label
    if kind: e["kind"] = kind
    e.update(kw)
    edges.append(e)
    return e["id"]


def V(id, title, nodeIds, parent="overview", **kw):
    v = {"id": id, "parent": parent, "title": title, "nodeIds": nodeIds}
    v.update(kw)
    views.append(v)


# ---------------------------------------------------------------- 1. system overview
N("member", "Member", "external", "Signs in with a Google work account", shape="person")
N("owner", "Organization owner (S)", "external", "Admission, projects, AI catalog", shape="person")
N("approver", "Project approver", "external", "Plan approval (Gate 1) and delivery acceptance (Gate 2)", shape="person")
N("operator", "Operator", "external", "Installs, upgrades, restores", shape="person")
N("web", "SDD web application", "frontend", "Next.js on Vercel: 12 screens, 121 API routes", opensView="web-layers")
N("supabase", "Supabase project", "database", "Postgres, Auth, Storage", opensView="data")
N("google", "Google sign-in", "external", "Work accounts, one domain")
N("cron", "Vercel Cron", "queue", "Export, mirror, health, journal")
N("blob", "Vercel Blob", "file", "Exports and attachment mirror")
N("connector", "Workstation connector", "backend", "CLI on the member's machine", shape="terminal")
N("runtime", "LM Studio / Ollama", "ai", "Local model, loopback only")
N("installer", "Installer", "backend", "install, upgrade, restore, diagnostics", shape="terminal", opensView="release")
N("agent", "Coding agent", "external", "Claude Code, Cursor, Codex: outside SDD", shape="robot")
N("github", "GitHub Actions", "cloud", "Gate, review evidence, releases", opensView="delivery")
N("kit", "SDD kit and tools", "file", "status.py, checks, release builder")

E("member", "web", "uses", weight=2)
E("owner", "web", "administers")
E("approver", "web", "decides gates")
E("web", "google", "sign-in", kind="guard")
E("web", "supabase", "reads under RLS, writes by functions", kind="state", weight=2)
E("cron", "web", "calls scheduled routes", kind="triggers")
E("web", "blob", "exports and mirror", kind="feeds")
E("connector", "web", "pairs, claims jobs, returns results", kind="calls")
E("connector", "runtime", "inference", kind="calls")
E("web", "agent", "handoff bundle (files)", kind="feeds")
E("agent", "web", "result file, uploaded by a person", kind="feeds")
E("operator", "installer", "runs")
E("installer", "supabase", "migrations, checks", kind="state")
E("installer", "web", "deploys the built app", kind="triggers")
E("github", "installer", "signed release archive", kind="feeds")
E("kit", "github", "checks run in CI", kind="guard")

views.append({"id": "overview", "parent": None, "title": "CyberOS SDD: what exists today",
              "caption": "One installation serves one organization. Open a stacked card to go deeper.",
              "nodeIds": ["member", "owner", "approver", "operator", "web", "supabase", "google", "cron", "blob",
                          "connector", "runtime", "installer", "agent", "github", "kit"],
              "containers": [
                  {"id": "c-people", "label": "People", "nodeIds": ["member", "owner", "approver", "operator"]},
                  {"id": "c-install", "label": "The installation (customer's own accounts)",
                   "nodeIds": ["web", "supabase", "cron", "blob"]},
                  {"id": "c-work", "label": "Member's workstation", "nodeIds": ["connector", "runtime"]},
                  {"id": "c-cs", "label": "CyberSkill: build and release", "nodeIds": ["github", "kit", "installer"]},
              ]})

# ---------------------------------------------------------------- 2. inside the web application
L = [("l-mw", "middleware.ts", "security", "Session refresh, 7-day idle bound, headers"),
     ("l-ui", "ui", "frontend", "Shell, lists, trace, refusal messages"),
     ("l-pages", "app: pages", "frontend", "12 screens", ),
     ("l-api", "app: api/v1", "backend", "121 routes in 25 groups"),
     ("l-domain", "domain", "backend", "Typed calls to the transition functions"),
     ("l-db", "db", "backend", "Session client, service-role client"),
     ("l-adapters", "adapters", "backend", "Spec Kit and OpenSpec projections"),
     ("l-handoff", "handoff", "backend", "Agent handoff package, result file"),
     ("l-ops", "ops", "backend", "Health, journal, alerts"),
     ("l-security", "security", "security", "CSP and header policy"),
     ("l-config", "config", "file", "The installation's own values"),
     ("l-fn", "Transition functions", "database", "security definer: identity, membership, version, idempotency"),
     ("l-rls", "Tables under RLS", "database", "111 migrations")]
for t in L: N(*t)
nodes[-len(L) + 2]["opensView"] = "screens"
E("l-mw", "l-pages", "every request", kind="guard")
E("l-pages", "l-ui", "renders")
E("l-ui", "l-api", "actions (one request id per intent)")
E("l-api", "l-domain", "calls")
E("l-domain", "l-db", "uses")
E("l-db", "l-fn", "writes", kind="state")
E("l-db", "l-rls", "reads as the user", kind="state")
E("l-fn", "l-rls", "the only writer", kind="state")
E("l-api", "l-adapters", "projections")
E("l-api", "l-handoff", "handoffs")
E("l-api", "l-ops", "cron routes")
E("l-mw", "l-security", "headers", kind="guard")
E("l-domain", "l-config", "reads")
V("web-layers", "Inside the web application", [t[0] for t in L],
  caption="Writes happen only in database functions; the application layers hold no authority of their own.",
  containers=[{"id": "c-next", "label": "app/src", "nodeIds": [t[0] for t in L[:11]]},
              {"id": "c-pg", "label": "Postgres (app/supabase/migrations)", "nodeIds": ["l-fn", "l-rls"]}])

# ---------------------------------------------------------------- 3. screens and navigation
S = [("s-home", "My work", "/ — your turn, in progress, for your information; your projects"),
     ("s-admin", "Organization", "/admin — the owner only: People · Projects · AI · Maintenance"),
     ("s-devices", "My workstation", "/devices — three steps: code, pairing, confirmation"),
     ("s-project", "Project", "/projects/[id] — Work · Capabilities and releases · Coverage · People and settings · Records"),
     ("s-draft", "Draft: Write", "…/drafts/[id] — save, make a package from this draft"),
     ("s-discovery", "Draft: Discover", "…/discovery/[id] — questions, assumptions, proposals"),
     ("s-package", "Package", "…/packages/[id] — stage line; Plan · Work · Deliveries · History"),
     ("s-revision", "Revision, plan approval (Gate 1)", "…/revisions/[id] — content, before approval, approve, exports, more"),
     ("s-submit", "Submit a delivery", "…/deliveries/new — five numbered parts"),
     ("s-delivery", "Delivery, delivery acceptance (Gate 2)", "…/deliveries/[id] — latest version open, a table per criterion, accept"),
     ("s-coverage", "Coverage", "…/coverage — a tab of Project"),
     ("s-capabilities", "Capabilities and releases", "…/capabilities — a tab of Project")]
for i, l, s in S: N(i, l, "frontend", s, shape="browser")
N("s-signin", "Sign in with Google", "security", "/auth/signin, /auth/callback, /auth/signout")
nav = [("s-home", "s-signin", "Sign in"), ("s-signin", "s-home", "signed in"),
       ("s-signin", "s-admin", "first owner"),
       ("s-home", "s-admin", "Organization (frame)"), ("s-home", "s-devices", "My workstation (frame)"),
       ("s-home", "s-project", "project name / queue item"), ("s-home", "s-revision", "Decide on the plan"),
       ("s-home", "s-delivery", "Decide on the delivery / Assess the delivery"),
       ("s-project", "s-draft", "Start a draft / draft title"), ("s-draft", "s-discovery", "Discover tab / Start a discovery"),
       ("s-project", "s-coverage", "Coverage tab"), ("s-project", "s-capabilities", "Capabilities and releases tab"),
       ("s-project", "s-package", "package title"), ("s-discovery", "s-draft", "Write tab"), ("s-draft", "s-package", "Make a package from this draft"),
       ("s-package", "s-revision", "#rev / stage line / Create revision"), ("s-package", "s-submit", "Submit a delivery"),
       ("s-package", "s-delivery", "delivery title"), ("s-submit", "s-delivery", "after submit"),
       ("s-delivery", "s-revision", "#rev"), ("s-delivery", "s-submit", "Submit a new version"),
       ("s-capabilities", "s-revision", "title #rev"), ("s-capabilities", "s-delivery", "title vN")]
for a, b, l in nav: E(a, b, l)
V("screens", "The 12 screens and how they link", [s[0] for s in S] + ["s-signin"], parent="web-layers",
  caption="Every signed-in screen has the frame (My work, My workstation, Organization) and a trail by record names. From My work to a waiting gate: one click.",
  containers=[{"id": "c-org", "label": "Organization", "nodeIds": ["s-home", "s-admin", "s-devices", "s-signin"]},
              {"id": "c-proj", "label": "Inside a project",
               "nodeIds": ["s-project", "s-draft", "s-discovery", "s-coverage", "s-capabilities"]},
              {"id": "c-pkg", "label": "Inside a package",
               "nodeIds": ["s-package", "s-revision", "s-submit", "s-delivery"]}])

# ---------------------------------------------------------------- 4. the main journey, as a flowchart


def flow(vid, title, steps, parent="screens", caption=None):
    """steps: (id, type, label) in order; decisions give ('id','D','label', {'yes':next,'no':target})"""
    ids = []
    for s in steps:
        nodes.append({"id": s[0], "type": "flow." + s[1], "label": s[2]})
        ids.append(s[0])
    for i, s in enumerate(steps[:-1]):
        if len(s) > 3:
            for lab, tgt in s[3].items():
                edges.append({"id": f"{s[0]}-{lab}", "type": "flow.Flow", "from": s[0], "to": tgt, "label": lab})
        else:
            edges.append({"id": f"{s[0]}-next", "type": "flow.Flow", "from": s[0], "to": steps[i + 1][0]})
    v = {"id": vid, "parent": parent, "diagram": "flowchart", "title": title, "direction": "down", "nodeIds": ids}
    if caption: v["caption"] = caption
    views.append(v)


flow("j-main", "Journey: from an idea to an accepted delivery", [
    ("jm-start", "Terminator", "A member has an intent"),
    ("jm-draft", "Process", "Project, Work tab: Start a draft"),
    ("jm-disc", "Process", "Draft, Discover tab: answer questions, confirm assumptions"),
    ("jm-ai", "Decision", "AI available?", {"yes": "jm-prop", "no": "jm-edit"}),
    ("jm-prop", "Process", "Send AI request, apply the proposal"),
    ("jm-edit", "ManualInput", "Draft, Write tab: edit by hand"),
    ("jm-pkg", "Process", "Draft: Make a package from this draft"),
    ("jm-rev", "Process", "Package, Plan tab: the new revision, filled from the draft"),
    ("jm-ready", "Process", "Revision: declare contributors, mark ready"),
    ("jm-review", "Decision", "Did the approver contribute?", {"yes": "jm-c11", "no": "jm-g1"}),
    ("jm-c11", "Process", "Another member reviews the exact content"),
    ("jm-g1", "Decision", "Plan approval (Gate 1): approve?", {"yes": "jm-hand", "no": "jm-rev"}),
    ("jm-hand", "Document", "Package, Work tab: export the handoff for a coding agent"),
    ("jm-code", "PredefinedProcess", "Coding and tests, outside SDD"),
    ("jm-submit", "Process", "Submit a delivery: version, runs, evidence"),
    ("jm-assess", "Process", "Evidence reviewer assesses each criterion"),
    ("jm-find", "Decision", "Blocking finding or unmet criterion?", {"yes": "jm-submit", "no": "jm-g2"}),
    ("jm-g2", "Decision", "Delivery acceptance (Gate 2): accept?", {"yes": "jm-cap", "no": "jm-submit"}),
    ("jm-cap", "Process", "Capabilities and releases: reconcile, record a release"),
    ("jm-end", "Terminator", "Accepted and released"),
], caption="Each box names the screen and tab first. Each person starts on My work, where the item waiting on them opens its screen.")
edges.append({"id": "jm-prop-join", "type": "flow.Flow", "from": "jm-prop", "to": "jm-pkg"})
edges[:] = [e for e in edges if e["id"] not in ("jm-prop-next", "jm-c11-next")]
edges.append({"id": "jm-c11-g1", "type": "flow.Flow", "from": "jm-c11", "to": "jm-g1"})

flow("j-ai", "Journey: pairing a workstation and getting an AI proposal", [
    ("ja-start", "Terminator", "A member wants AI help"),
    ("ja-code", "Process", "My workstation, step 1: get a pairing code"),
    ("ja-pair", "ManualInput", "Terminal: npm run connector -- pair <code>"),
    ("ja-att", "Process", "My workstation, step 3: confirm this workstation (attestation)"),
    ("ja-prof", "Decision", "Profile enabled by S and selected by A?", {"yes": "ja-req", "no": "ja-off"}),
    ("ja-off", "Terminator", "AI unavailable: manual work continues"),
    ("ja-req", "Process", "Draft, Discover tab: send AI request to your workstation"),
    ("ja-claim", "Process", "Connector claims the job, calls the local model"),
    ("ja-shape", "Decision", "Result keeps the draft's fields and types?", {"yes": "ja-load", "no": "ja-fail"}),
    ("ja-fail", "Terminator", "Refused as invalid output: nothing stored"),
    ("ja-load", "Process", "Draft, Discover tab: load the proposal, apply or discard"),
    ("ja-end", "Terminator", "Draft has a new version"),
], caption="In 1.0.0 no profile is enabled: no local model passed the evaluation (DEC-238).")
edges[:] = [e for e in edges if e["id"] not in ("ja-off-next", "ja-fail-next")]

flow("release", "From a tag to a running installation", [
    ("r-tag", "Terminator", "Stephen pushes tag sdd-vX.Y.Z"),
    ("r-build", "Process", "build: tests, records check, app build, archive"),
    ("r-sign", "Process", "sign: release key in the protected environment"),
    ("r-verify", "Process", "verify: signature against the installer's pinned key"),
    ("r-arch", "Document", "Signed archive: app, migrations, kit, notes, release.json"),
    ("r-pre", "Process", "Installer preflight: signature, checksums, configuration"),
    ("r-mode", "Decision", "Fresh installation?", {"yes": "r-apply", "no": "r-backup"}),
    ("r-backup", "Process", "Upgrade: backup, maintenance flag on"),
    ("r-apply", "Process", "Apply migrations (dry run first), first owner"),
    ("r-check", "Decision", "Checks pass? RLS on, no grant outside the catalog", {"yes": "r-deploy", "no": "r-stop"}),
    ("r-stop", "Terminator", "Stop: old build keeps serving, restore path given"),
    ("r-deploy", "Process", "Deploy the prebuilt app, flag off"),
    ("r-report", "Document", "Install or upgrade report"),
    ("r-end", "Terminator", "Installation running"),
], parent="overview", caption="Publishing to a release channel is not built yet (T-DIST01-12).")
edges.append({"id": "r-backup-apply", "type": "flow.Flow", "from": "r-backup", "to": "r-apply"})
edges[:] = [e for e in edges if e["id"] not in ("r-backup-next", "r-stop-next")]

# ---------------------------------------------------------------- 5. how a change is delivered
D = [("d-agent", "Coding agent session", "external", "Commits on its own branch"),
     ("d-pr", "Pull request", "cloud", "Against impl/first-wave"),
     ("d-gate", "sdd gate", "security", "Governed paths, secrets, tests, records, semgrep"),
     ("d-rev", "review evidence", "security", "Approval rule per author"),
     ("d-ar", "Independent agent review", "ai", "For app/, sdd/tools/, .github/"),
     ("d-main", "impl/first-wave", "cloud", "Merge commits only"),
     ("d-prev", "cyberos-preview", "frontend", "Redeployed on every merge"),
     ("d-stg", "staging database", "database", "Migrations land here first; remote suite"),
     ("d-pilot", "pilot database", "database", "Behind the preview"),
     ("d-prod", "main database", "database", "Schema 0088; waits for the cut-over")]
for t in D: N(*t)
E("d-agent", "d-pr", "pushes, opens", step=1)
E("d-pr", "d-gate", "required check", kind="guard", step=2)
E("d-pr", "d-rev", "required check", kind="guard", step=2)
E("d-ar", "d-pr", "findings, never approval", kind="feeds", step=3)
E("d-pr", "d-main", "merge on green", step=4)
E("d-main", "d-prev", "deploys", kind="triggers", step=5)
E("d-main", "d-stg", "migrations", kind="state", step=5)
E("d-stg", "d-pilot", "after the suite passes", kind="state", step=6)
E("d-pilot", "d-prod", "per-push authorization", kind="state", step=7)
V("delivery", "How a change reaches each environment", [t[0] for t in D],
  caption="One-person mode since constitution v0.9: no second person is waited for, except on .github/ changes.")

# ---------------------------------------------------------------- 6. data: entity-relationship views


def ent(name, cols):
    """cols: 'name' | 'name:pk' | 'name>table' (foreign key to table.id)"""
    members = []
    for c in cols:
        props = {}
        if c.endswith(":pk"):
            c = c[:-3]; props["primaryKey"] = True
        if ">" in c:
            c, _t = c.split(">"); props["foreignKey"] = True
        members.append({"id": f"t-{name}.{c}", "type": "er.Column", "label": c, "props": props})
    nodes.append({"id": f"t-{name}", "type": "er.Entity", "label": name, "members": members})
    return f"t-{name}"


def rel(a, b, label, many="0..*"):
    edges.append({"id": f"r-{a}-{b}-{label.replace(' ', '_')}", "type": "er.Relationship", "from": f"t-{a}",
                  "to": f"t-{b}", "label": label,
                  "props": {"identifying": False, "ends": {"from": {"multiplicity": "1"}, "to": {"multiplicity": many}}}})


def er(vid, title, tables, caption):
    views.append({"id": vid, "parent": "data", "diagram": "er", "title": title, "notation": "crowsfoot",
                  "caption": caption, "nodeIds": [f"t-{t}" for t in tables]})


ent("users", ["id:pk", "email", "admitted_at", "admitted_by>users"])
ent("org_admins", ["user_id>users", "effective_from", "effective_to"])
ent("god_holders", ["user_id>users", "granted_by>users", "revoked_by>users"])
ent("overrides", ["id:pk", "rule_id", "subject_kind", "subject_sha256", "actor_id>users", "rationale"])
ent("installation_decisions", ["id:pk", "method", "actor_id>users", "reason"])
ent("projects", ["id:pk", "name", "created_by>users"])
ent("memberships", ["project_id>projects", "user_id>users", "effective_from", "effective_to"])
ent("approver_assignments", ["project_id>projects", "user_id>users", "effective_from", "effective_to"])
ent("evidence_reviewer_designations", ["project_id>projects", "user_id>users", "designated_by>users"])
for a, b, l in [("users", "org_admins", "is owner"), ("users", "god_holders", "holds GOD"),
                ("users", "overrides", "records"), ("users", "installation_decisions", "acts in"),
                ("users", "memberships", "is member"), ("projects", "memberships", "has"),
                ("projects", "approver_assignments", "has approver"), ("users", "approver_assignments", "approves"),
                ("projects", "evidence_reviewer_designations", "has reviewer"),
                ("users", "evidence_reviewer_designations", "reviews")]:
    rel(a, b, l)
er("er-access", "Data: organization, access and projects",
   ["users", "org_admins", "god_holders", "overrides", "installation_decisions", "projects", "memberships",
    "approver_assignments", "evidence_reviewer_designations"],
   "Roles are effective ranges: a row with no end is the current holder.")

ent("drafts", ["id:pk", "project_id>projects", "title", "current_version"])
ent("draft_versions", ["draft_id>drafts", "kind", "version", "base_version", "content_sha256"])
ent("conversations", ["id:pk", "draft_id>drafts", "intent", "status"])
ent("questions", ["id:pk", "conversation_id>conversations", "seq", "source", "status"])
ent("answers", ["question_id>questions"])
ent("assumptions", ["conversation_id>conversations", "status", "retracted_at"])
ent("proposals", ["id:pk", "conversation_id>conversations", "base_version", "status", "applied_version"])
ent("context_selections", ["conversation_id>conversations", "ref_type", "content_sha256"])
for a, b, l in [("drafts", "draft_versions", "has versions"), ("drafts", "conversations", "discussed in"),
                ("conversations", "questions", "asks"), ("questions", "answers", "answered by"),
                ("conversations", "assumptions", "records"), ("conversations", "proposals", "yields"),
                ("conversations", "context_selections", "uses")]:
    rel(a, b, l)
er("er-discovery", "Data: discovery and drafts",
   ["drafts", "draft_versions", "conversations", "questions", "answers", "assumptions", "proposals",
    "context_selections"], "A proposal changes a draft only when a member applies it.")

ent("packages", ["id:pk", "project_id>projects", "title", "current_approved_revision"])
ent("package_revisions", ["id:pk", "package_id>packages", "rev", "predecessor_id>package_revisions", "content_sha256", "status"])
ent("contributions", ["revision_id>package_revisions", "human_id>users", "kind"])
ent("reviews", ["id:pk", "revision_id>package_revisions", "reviewer_id>users", "subject_sha256", "blocking_count"])
ent("authorizations", ["package_id>packages", "state", "reason", "seq"])
ent("decisions", ["id:pk", "package_id>packages", "revision_id>package_revisions", "submission_id>submissions", "gate", "verdict", "subject_sha256", "override_id>overrides"])
ent("deliveries", ["id:pk", "package_id>packages", "title"])
ent("submissions", ["id:pk", "delivery_id>deliveries", "revision_id>package_revisions", "version", "content_sha256", "submitter_id>users"])
ent("evidence_items", ["submission_id>submissions", "object_sha256>objects", "result"])
ent("assessments", ["submission_id>submissions", "criterion", "verdict", "assessor_id>users"])
ent("findings", ["id:pk", "submission_id>submissions", "severity", "criterion_id", "raised_by>users"])
ent("finding_resolutions", ["finding_id>findings", "status", "actor_id>users"])
ent("objects", ["sha256:pk", "mirror_status"])
for a, b, l in [("packages", "package_revisions", "has revisions"), ("package_revisions", "contributions", "credits"),
                ("package_revisions", "reviews", "reviewed by"), ("packages", "authorizations", "authorized by"),
                ("package_revisions", "decisions", "Gate 1 on"), ("packages", "deliveries", "delivered by"),
                ("deliveries", "submissions", "has versions"), ("package_revisions", "submissions", "answered by"),
                ("submissions", "decisions", "Gate 2 on"), ("submissions", "evidence_items", "carries"),
                ("objects", "evidence_items", "stores"), ("submissions", "assessments", "assessed by"),
                ("submissions", "findings", "raises"), ("findings", "finding_resolutions", "resolved by")]:
    rel(a, b, l)
er("er-gates", "Data: packages, gates and deliveries",
   ["packages", "package_revisions", "contributions", "reviews", "authorizations", "decisions", "deliveries",
    "submissions", "evidence_items", "assessments", "findings", "finding_resolutions", "objects"],
   "A delivery has no stored state: accepted, changes requested and out of date are computed.")

ent("profiles", ["id:pk", "name", "runtime", "route_class", "model_id", "paid", "enabled"])
ent("project_profiles", ["project_id>projects", "profile_id>profiles", "is_default"])
ent("inference_jobs", ["id:pk", "conversation_id>conversations", "profile_id>profiles", "device_id>devices", "status", "refusal_reason", "lease_until"])
ent("allowance_reservations", ["job_id>inference_jobs", "period", "amount_usd", "status"])
ent("devices", ["id:pk", "user_id>users", "name", "token_hash", "revoked_at", "last_seen_at"])
ent("pairing_codes", ["code:pk", "user_id>users", "expires_at", "used_at"])
ent("device_attestations", ["device_id>devices", "runtime", "config_sha256", "expires_at", "superseded_at", "revoked_at"])
for a, b, l in [("profiles", "project_profiles", "selected in"), ("profiles", "inference_jobs", "runs"),
                ("devices", "inference_jobs", "claims"), ("inference_jobs", "allowance_reservations", "reserves"),
                ("devices", "device_attestations", "attested by")]:
    rel(a, b, l)
er("er-ai", "Data: AI profiles, jobs and devices",
   ["profiles", "project_profiles", "inference_jobs", "allowance_reservations", "devices", "pairing_codes",
    "device_attestations"], "route_class is local or cloud; no cloud adapter exists yet.")

DG = [("dg-access", "Organization, access, projects", "9 tables", "er-access"),
      ("dg-discovery", "Discovery and drafts", "8 tables", "er-discovery"),
      ("dg-gates", "Packages, gates, deliveries", "13 tables", "er-gates"),
      ("dg-ai", "AI profiles, jobs, devices", "7 tables", "er-ai"),
      ("dg-states", "Records that change state", "6 state machines", "states")]
for i, l, s, o in DG: N(i, l, "database", s, opensView=o)
N("dg-other", "Also in the schema", "file", "exports, handoffs, recovery, maintenance, coverage, generation, adapters, releases, journal")
E("dg-access", "dg-discovery", "project owns drafts", kind="state")
E("dg-discovery", "dg-gates", "draft fills a revision", kind="feeds")
E("dg-discovery", "dg-ai", "conversation requests AI", kind="calls")
E("dg-access", "dg-gates", "approver decides", kind="guard")
V("data", "The data, by area", [d[0] for d in DG] + ["dg-other"],
  caption="About 70 tables in 111 migrations. Open an area for its tables.")

# ---------------------------------------------------------------- 7. state machines


def sm(vid, title, states, trans, caption=None):
    """states: (id,label) ; '*' is the initial pseudostate; trans: (from,to,trigger)"""
    ids = []
    p = vid + "-"
    nodes.append({"id": p + "init", "type": "uml.Pseudostate", "props": {"kind": "initial"}}); ids.append(p + "init")
    for i, l in states:
        nodes.append({"id": p + i, "type": "uml.State", "label": l}); ids.append(p + i)
    for k, (a, b, t) in enumerate(trans):
        e = {"id": f"{p}t{k}", "type": "uml.Transition", "from": p + ("init" if a == "*" else a), "to": p + b}
        if t: e["props"] = {"trigger": t}
        edges.append(e)
    v = {"id": vid, "parent": "states", "diagram": "uml.state-machine", "title": title, "nodeIds": ids}
    if caption: v["caption"] = caption
    views.append(v)


sm("sm-revision", "State: a package revision",
   [("draft", "Draft"), ("ready", "Ready"), ("approved", "Approved"), ("superseded", "Superseded")],
   [("*", "draft", "create revision"), ("draft", "ready", "mark ready"), ("ready", "approved", "Gate 1 approve"),
    ("approved", "superseded", "a later revision is approved")],
   "Out of date is computed: a draft or ready revision that does not build on the current approved one.")
sm("sm-job", "State: an AI request",
   [("queued", "Queued"), ("claimed", "Claimed"), ("completed", "Completed"), ("refused", "Refused"),
    ("failed", "Failed"), ("cancelled", "Cancelled"), ("expired", "Expired")],
   [("*", "queued", "send request"), ("*", "refused", "paused, no profile, or cap"),
    ("queued", "claimed", "connector claims (60 s lease)"), ("claimed", "queued", "lease lapses"),
    ("claimed", "completed", "result stored as a proposal"), ("claimed", "refused", "conditions no longer hold"),
    ("claimed", "failed", "connector reports failure"), ("queued", "cancelled", "member cancels"),
    ("claimed", "cancelled", "member cancels"), ("queued", "expired", "deadline passes"),
    ("claimed", "expired", "deadline passes"), ("queued", "refused", "paused or profile removed")],
   "At most one live request per conversation.")
sm("sm-proposal", "State: a proposal",
   [("proposed", "Proposed"), ("applied", "Applied"), ("conflicted", "Conflicted"), ("discarded", "Discarded")],
   [("*", "proposed", "AI result or a member's proposal"), ("proposed", "applied", "apply"),
    ("proposed", "conflicted", "apply on a changed draft"), ("proposed", "discarded", "discard"),
    ("conflicted", "discarded", "discard")])
sm("sm-auth", "State: implementation authorization",
   [("active", "Active"), ("paused", "Paused")],
   [("*", "active", "Gate 1 approve"), ("active", "paused", "approver pauses, with a reason"),
    ("paused", "active", "approver resumes")], "Each change is a new row; the latest one counts.")
sm("sm-attest", "State: a workstation attestation",
   [("current", "Current"), ("superseded", "Superseded"), ("expired", "Expired"), ("revoked", "Revoked")],
   [("*", "current", "record attestation"), ("current", "superseded", "a new attestation for the device"),
    ("current", "expired", "30 days pass"), ("current", "revoked", "owner or S revokes")],
   "All four are computed from timestamps.")
sm("sm-owner", "State: owner recovery",
   [("none", "No recovery pending"), ("pending", "Pending (7 days)"), ("moved", "Owner role moved")],
   [("*", "none", "first owner signs in"), ("none", "pending", "installer: recover-owner"),
    ("pending", "pending", "installer: recover-owner again"), ("pending", "none", "current S cancels, or hands over"),
    ("pending", "moved", "the named person signs in"), ("none", "moved", "S hands over the role")])
SM = [("sm-revision", "Package revision", "4 states"), ("sm-job", "AI request", "7 states"),
      ("sm-proposal", "Proposal", "4 states"), ("sm-auth", "Authorization", "2 states"),
      ("sm-attest", "Attestation", "4 states, computed"), ("sm-owner", "Owner recovery", "3 states")]
for i, l, s in SM: N("g-" + i, l, "database", s, opensView=i)
N("g-delivery", "Delivery", "file", "No stored state: accepted, changes requested, out of date are computed")
V("states", "Records that change state", ["g-" + s[0] for s in SM] + ["g-delivery"], parent="data",
  caption="Six of about 140 state sets (audit of 2026-11-10); the ones a user meets on a screen.")

# journeys hang under the screens view through two cards
N("jc-main", "Journey: idea to accepted delivery", "file", "20 steps over 9 screens", opensView="j-main")
N("jc-ai", "Journey: workstation and AI proposal", "file", "12 steps", opensView="j-ai")
next(v for v in views if v["id"] == "screens")["nodeIds"] += ["jc-main", "jc-ai"]

out = sys.argv[1]
os.makedirs(os.path.dirname(out), exist_ok=True)
json.dump({"schemaVersion": 2, "title": "CyberOS SDD: what exists today", "root": "overview",
           "nodes": nodes, "edges": edges, "views": views}, open(out, "w"), indent=1, ensure_ascii=False)
print(len(nodes), "nodes", len(edges), "edges", len(views), "views")
