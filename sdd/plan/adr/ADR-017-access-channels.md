---
id: ADR-017
title: The access surface - one API, the CLI, local and remote MCP, and the paired credential
status: proposed (revision v0.27)
derives_from: baseline v0.8 D-067, D-068, proposals 1, 2, 12 and 13, AC-CH-01 to 03, R-57, R-58 (DEC-379, DEC-380); baseline v0.9 D-075 (DEC-382, DEC-383); spec §27 REQ-CH-01 to 09, AC-CH-04, AC-90 (v0.23); ADR-003; ADR-014; ADR-016
---

# ADR-017 - The access surface

**Context.** Every route of the application is under `app/src/app/api/v1/` and reads its caller in `app/src/app/api/_lib.ts`: a Supabase session from the browser, a device token (`cyb_`) on the connector's routes, the scheduler's secret on the job routes, and, once SDD-GOD-02 merges, a service credential (`cyos_svc_`) on every route (ADR-016 point 1a). No tool list exists, and nothing outside the browser and the shells calls the API. Baseline v0.8 makes the API the one interface of the CLI and of both MCP forms, with a paired credential per person and device (D-068).

**Decision (proposed).**
1. **One reader, one more prefix.** `_lib.ts` reads `Authorization: Bearer <value>` once, as it does for the service credential, and tells the kinds apart by prefix: `cyos_pat_` is a paired credential. A paired credential resolves to its person; the route then runs exactly as for that person's browser session, through the same membership checks, the module guard and the route's refusals. A route declared as an approval (point 4) refuses it first. The header and every query parameter of the MCP flow are removed from the request object before any logger sees it.
2. **The credential.** `paired_credentials (id, user_id, device_label, hash, created_at, expires_at, revoked_at, revoked_by, last_used_at)`: `hash` is SHA-256 of the secret; `expires_at` at most 90 days after `created_at`; a new pairing for the same person and device label revokes the earlier one in the same transaction. `create_paired_credential` runs only in a browser session (refused for any bearer); `revoke_paired_credential` is the owner's or S's. `is_valid_credential(hash)` is the one function that decides validity (not revoked, not expired, its person still admitted). Never a GOD holding: `is_current_god` reads the person, and an act's approval refuses any bearer (point 4).
3. **Tools from the declaration.** `app/src/domain/modules.ts` gains, per module and for the core, `tools: { name, kind: 'read'|'write', route, method, inputSchema }[]`. The CLI and MCP list tools by calling `GET /api/v1/tools`, which returns the tools of modules that are on and entitled and whose routes the caller's rights allow at that moment, and call a tool by calling its route. A test fails when a declared tool names no route or when a route a tool names is an approval.
4. **Approvals declared.** The declaration marks approval routes (`approval: true`): the Gate 1 and Gate 2 verdicts, acceptance, `approve_god_act`, the direction token and the inbox grant and decline. `_lib.ts` refuses any bearer on them with `approval_needs_session`, a rule code a GOD act may set aside (v0.8 proposal 12).
5. **The CLI and local MCP.** A Node package `cyberos` in `tools/cyberos/` (outside `app/`, published with the release): `cyberos login <installation>` opens the person's browser at `/connect/cli`, where the signed-in person approves; the CLI receives the secret over a loopback redirect and stores it in the operating system's keychain. `cyberos mcp` serves MCP over stdio from the same tool list.
6. **Remote MCP.** `/api/v1/mcp` speaks MCP's streamable HTTP transport. It is refused `remote_mcp_off` while S's switch is off. Its authorization is the MCP authorization flow: the installation publishes its own authorization-server metadata, accepts dynamic client registration, and at `/connect/mcp` the signed-in person approves the client, which makes a paired credential labelled with the client's name; the token endpoint returns that credential. No outside identity service is involved.
7. **Agent accounts.** A service credential reaches the same tools; ADR-019 states its rights.

**Consequences.** One place decides who a caller is, and the tool list can never exceed the routes. Remote MCP adds a public surface only where S turns it on (R-58). A person who pairs an agent accepts R-57.

**Alternatives considered.** A separate API for agents: two surfaces to keep in step, rejected. Long-lived tokens without expiry: against v0.8 proposal 1. An outside OAuth provider for remote MCP: adds a party that sees sign-ins, rejected.
