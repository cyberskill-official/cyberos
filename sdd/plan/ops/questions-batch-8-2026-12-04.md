# Questions batch 8: foundation work now (improvement notes, the agent CLI and MCP surface, module entitlement), 2026-12-04

Analyst session of 2026-12-04, branch `analyst/settle-god02-questions-2026-12-04`, from analyst-handoff-6. DEC-377 records Stephen's directions: all three are foundation work drafted now and built as soon as they pass Gate 1, with an optional fetch of a new entitlement file. Each changes baseline-level text: REQ-DIST-12 keeps API, CLI and MCP channels, CyberSkill operation of or telemetry from installations, and licence purchase out of 1.0; REQ-MOD-03 lets only S switch a module; D-033 sends nothing out of an installation; REQ-HND-01 and REQ-AI-11 stay as they are (no MCP is required, and the connector still omits tool and MCP fields). So the answers become a baseline v0.8 delta and a revision, each to Gate 1. Answer "as recommended" or name the exceptions (DEC-333).

## P. Packaging

### P1. Which package carries this

- A (recommended): one baseline v0.8 delta now, carrying these three, the calver move (DEC-372, DEC-373) and the v0.27 directions already given (DEC-371, DEC-374); then revision v0.27 as the foundation package (improvement notes, the CLI and MCP surface with each module's declared tools, entitlement and its fetch, the update notice and the install contract), built first; EVOLVE's loop and scopes follow in the next revision. The foundation is what EVOLVE and every later module stands on, so it goes first.
- B: everything, EVOLVE included, in one revision v0.27. One gate, but the largest package so far, and the foundation waits for EVOLVE's review.
- C: a small revision for these three only, before v0.27. Fastest to the build, but the install contract and update notices, which these touch, would be stated twice.

## N. Improvement notes back to the origin

### N1. Where the note lives

- A (recommended): in the core. A module-improvement note is a core record kind (module id and version, the place found, what went wrong, the proposed change, the evidence), written by people and agents during work, kept local, and available whether or not EVOLVE is installed. CyberOS itself and its own modules use the same kind, their channel being this repository's records.
- B: in EVOLVE. Only installations with EVOLVE could collect notes, which leaves out most customers.

### N2. How a note leaves the installation

- A (recommended): only by a person at the receiving side, per note or per batch, after a preview that shows exactly what will be sent and blocks anything a secret scan or the project-content rule flags; channels: a prefilled issue or pull request on the origin repository, or an export file. No background sending; the sender shows the identity they choose. REQ-DIST-12 and D-033 are restated: a send a person starts, after a preview, is not telemetry or CyberSkill access.
- B: as A, plus an optional automatic send S can turn on. Faster feedback, but it is telemetry under REQ-DIST-12 and needs its own terms.

### N3. Intake at the origin

- A (recommended): notes arrive as issues or pull requests on the origin repository; until EVOLVE exists, the analyst session dedupes them by module and version and puts them to Stephen as questions; an accepted note becomes a revision, a release and the update notice of DEC-374. EVOLVE takes over the dedupe and triage once built.
- B: a separate intake screen in CyberOS for CyberSkill. More to build now, and the origin repository already holds the records.

## C. The agent CLI and MCP surface

### C1. What an agent signs in as

- A (recommended): a paired credential per person and device, made by the person in their signed-in session (as the connector's pairing, ADR-003), carrying that person's rights only, with an expiry, revocable by the person and by S, never logged; it is never a GOD holding, and a GOD act's approval, a gate verdict and a direction token still need the person's own signed-in browser session.
- B: a personal access token the person copies from a settings screen. Simpler, but a copied token is easier to leak and has no device binding.
- C: the service identities of SDD-GOD-02 (`cyos_svc_`). They are S's agents, not a person's, so they do not fit "the user's rights only".

### C2. Where the MCP server runs

- A (recommended): one local MCP server shipped with the CLI (`cyberos mcp`, stdio), calling the installation's existing HTTP API with the paired credential; no new server in the application, and every tool passes the same guards, module guard and refusals as the route it calls.
- B: a remote MCP endpoint inside the application. Reachable without installing anything, but a new public surface on every installation.

### C3. Which tools exist

- A (recommended): each module declares its tools in the module declaration, each tool naming the existing route it calls; a module that is off, or not entitled, has no tools; the CLI and MCP list only what the person's rights and the module switch allow. Read and write tools both, except approvals (gate verdicts, GOD act approval, direction tokens), which stay in the browser.
- B: read-only tools first, write tools in a later revision.

## E. Module entitlement controlled by CyberSkill

### E1. Which modules need an entitlement

- A (recommended): every module except the core, SDD included, since Stephen sells modules; CyberSkill's own installation receives its file at the upgrade that brings entitlement, so nothing it uses today switches off. A fresh installation without a file shows the core and a notice naming the missing entitlement.
- B: SDD always included, only add-on modules need an entitlement. Every customer then gets SDD whether bought or not.

### E2. S's role against the entitlement

- A (recommended): S switches on only an entitled module and switches off any module at any time; the entitlement never switches a module on by itself. A GOD act never sets the entitlement aside (a new code that, like `god:not_owner`, is never set aside), since it is CyberSkill's licence term, not one of the installation's rules.
- B: as A, but a GOD act may switch on a module that is not entitled.

### E3. What the end time does

- A (recommended): S sees a notice from 30 days before the end; at the end, or when the file is missing or fails to verify, the module turns off under the existing off rules (every record kept, nothing published, refused at every entry, the core and switching off never depending on it); a new valid file lets S switch it on again.
- B: a grace period after the end in which the module stays on with a warning.

### E4. Payment

- A (recommended): stays outside the application; REQ-DIST-12's "in-app billing or licence purchase" stays out of 1.0; CyberSkill issues files after payment by its own means.
- B: an in-app purchase flow.

### E5. The file and who issues it

- A (recommended): a file per installation (a random installation id made at install, never derived from the customer's name; the module ids; an end time; an issue serial), signed with a CyberSkill key held offline, the installation holding only the public key, as `kit-signer.pub` does for the kit; a signing tool in CyberSkill's own repository; the operator installs a file through the installer.
- B: signed online by a CyberSkill service at each request.

### E6. The optional fetch

Stephen chose to include it (DEC-377). What remains is how it behaves.

- A (recommended): off by default, turned on by S; once a day at a fixed time a scheduled job asks a CyberSkill endpoint for the newest file for this installation id, sending only that id and the serial of the file it holds (so the answer can be "unchanged"), no usage and no records; it installs the answer only if the signature verifies, the installation id matches and the serial is newer; a failed fetch changes nothing and keeps the current file until its end time; the endpoint serves files already signed, so no signing key is online. REQ-DIST-12 and D-033 are restated: this fetch, and the update check of DEC-374, are outbound requests S turns on that carry no usage, not telemetry or CyberSkill access.
- B: as A, but it also sends the installation's version, so CyberSkill sees which release each customer runs. More useful to CyberSkill, but that is telemetry.

## What the packages then carry

If answered as recommended: a baseline v0.8 delta (REQ-DIST-12 and D-033 restated; REQ-MOD-03 and D-047 qualified by entitlement; new D-items for notes, the agent surface and entitlement; the calver move; the v0.27 directions), reviewed and accepted first, then revision v0.27, the foundation package (spec, plan, ADRs for entitlement and the agent surface, tasks), reviewed until nothing of medium or higher is open, then Gate 1.

## Answered

DEC-379: every item A, C2 widened to local and remote MCP (the remote endpoint off until S turns it on), and the channels named as delivery channels, access channels and the improvement note back to the origin.
