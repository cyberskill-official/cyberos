# Questions batch 9: working through CyberOS, the agent account, the approval inbox and the runner, 2026-12-04

Analyst session of 2026-12-04, branch `analyst/settle-god02-questions-2026-12-04`, from analyst-handoff-7. DEC-381 records Stephen's directions: work moves from his own terminal to CyberOS, with agents running around the clock on a hosted runner under the cyberskill-agent account (least privilege, never GOD) and an approval inbox only his own identity can grant; the account, the inbox, the CLI and MCP surface and the runner belong to the CyberOS core, LUMI being a module on top that approves nothing; foundation work, not after 1.0. These change baseline-level text accepted this morning (v0.8 D-068 and D-070 cover the CLI and MCP but not a runner or an inbox; D-050 says no runner service is hosted by CyberOS or CyberSkill; D-046 says nothing in the baseline decides LUMI; REQ-HND-01 needs no MCP, which stays true). So the answers become a baseline v0.9 delta and a revision, each to Gate 1. Answer "as recommended" or name the exceptions (DEC-333).

## W. Where it goes and when

### W1. Which package carries it

- A (recommended): a small baseline v0.9 delta now, then revision v0.27 (not drafted yet) carries it beside the v0.8 foundation work: the agent account and the approval inbox in v0.27, built first with the CLI and MCP; the runner in the same revision as a contract, its host waiting on Stephen's spending approval. One revision, one Gate 1, and the inbox is designed with the CLI and MCP it uses.
- B: revision v0.27 as planned for v0.8 only; the account, inbox and runner in the next revision. v0.27 reaches Gate 1 sooner, but the CLI and MCP are designed without the inbox they feed.
- C: everything, the runner's host included, in v0.27, approving the spending in the same gate. Fastest to a running runner, but Gate 1 would also authorize spending, which is a separate approval (DEC-066).

## A. The agent account

### A1. What the account is in the product

- A (recommended): a service identity of the installation (the kind SDD-GOD-02 already makes, `cyos_svc_`), registered by S with an answerable person, rights given per project by S or the project's designated approver, least privilege, every act recorded under it; it never approves anything a person must approve (D-004), and in CyberSkill's own installation it is the cyberskill-agent account of DEC-342 answer 3 (T-GOD02-07).
- B: a paired credential of Stephen's (v0.8 D-068). Simpler, but its acts are recorded as Stephen's, which hides which acts an agent did.

### A2. Never GOD: product rule or Stephen's choice

Stephen chose that the runner's account does not hold GOD. v0.7 D-065 lets S grant GOD to an agent on S's responsibility.

- A (recommended): Stephen's choice for CyberSkill's own installation and this repository, recorded as a standing direction; the product keeps D-065 for customers' S. A customer's S may still grant GOD to their own agent, with the risks stated (R-54).
- B: a product rule: a runner's account can never hold GOD, a new exception to D-065. Safer by default, but it overrides DEC-350's "no restriction on GOD" for every customer.

## I. The approval inbox

### I1. What an inbox grant is

- A (recommended): the inbox lists every pending request, and granting opens the same act the person would make anyway (a gate verdict, an acceptance, a GOD act's statement of the risks), done in their signed-in browser session and recorded as today; only new kinds of request (spending, a database push staging included, a tag or release, a change to approved text or the constitution, a choice the approved text does not settle, an action a rule refused) get a new record, a grant naming the request, the person and the time. No approval is ever a tool (v0.8 D-068).
- B: one generic "approve" record for every kind. Simpler to build, but a gate verdict would then exist in two forms, the gate's own and the inbox's.

### I2. Who may grant, in a customer installation

- A (recommended): whoever the rule for that act names (the designated approver for a gate, S for spending and the module switch, a GOD holder's approver for a GOD act); in CyberSkill's own installation that is Stephen for every kind, as he asked. The agent account never grants, its own requests included.
- B: S only, for every kind. Matches Stephen's own case, but takes gate verdicts away from projects' designated approvers.

### I3. How a grant reaches this repository's records

- A (recommended): a grant for work in this repository is quoted, with its record id, by the analyst session in the decision row, as Stephen's words in a session are quoted today; implementer and runner sessions still never write decision rows.
- B: CyberOS writes the decision row itself. Fewer steps, but the decision log would gain a second writer outside the analyst session.

## R. The runner

### R1. Where runners run

- A (recommended): the core declares a runner contract (take work from CyberOS through the CLI and MCP, work in its own worktree, push branches only, write results back, one heavy run at a time, a spending cap and a stop switch in CyberOS, never a production database credential, never a ruleset change); a runner runs on a host the organization runs (a cloud machine, an office machine, or its code host's CI). For CyberSkill, a small host Stephen approves as spending. D-050's "no runner service is hosted by CyberOS or CyberSkill" stays true: CyberSkill runs only its own.
- B: runners only on the code host's CI (as EVOLVE today). No new host to run, but CI time limits cut long work and nothing runs around the clock between jobs.
- C: a runner service CyberSkill hosts for customers. Easiest for customers, but it is CyberSkill operating customer work, which REQ-DIST-12 and D-027 keep out.

### R2. What the runner may spend and touch

- A (recommended): only its own tokens and its own AI key; a spending cap per day and per month in CyberOS, reaching which pauses it until a grant; the stop switch takes effect before its next push, merge or record write (as EVOLVE's kill switch, D-054); it never holds a production database credential, so a database push is always an inbox request done by a person.
- B: as A without a daily cap, the month's only. Fewer pauses, but a runaway day can spend most of a month.

## L. LUMI

### L1. How DEC-330's LUMI entry is restated

- A (recommended): one sentence added to the baseline beside D-046's working names: when LUMI comes, it is a module on top of the core's agent account, inbox, CLI, MCP and runner; the conversational front that takes work, summarizes the modules' state, hands work to the runner and brings approval requests up; it approves nothing. Nothing else about LUMI is decided, and no work on it is authorized.
- B: leave DEC-330 as it is until LUMI's own baseline. The core is then designed without the stated split.

## What the packages then carry

If answered as recommended: a baseline v0.9 delta (the agent account, the inbox, the runner contract, D-050 and REQ-DIST-12 restated for runners the organization runs, the LUMI sentence), reviewed and accepted, then revision v0.27 carrying v0.8 and v0.9 together, reviewed until nothing of medium or higher is open, then Gate 1. The runner's host is a separate spending approval. Meanwhile, with no build: Claude Code Remote Control or cloud sessions let Stephen drive work away from his desk.

## Answered

DEC-382: every item A.
