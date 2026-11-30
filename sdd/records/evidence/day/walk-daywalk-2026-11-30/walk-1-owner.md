# T-DAY01-11 walk 1: organization owner (daywalk, 2026-11-30)

- Role: organization owner (account A, the installation's FIRST_OWNER_EMAIL). Walked by Stephen, recorded, no guides, no questions.
- Installation: daywalk (DEC-345), https://cyberos-daywalk.vercel.app, deployment dpl_eGKfcACuYQwGfiCTdTmEFDqwe9Tf from 0d5ec35aa (app/src and app/supabase trees of d47504bdd); database daywalk at 0142.
- Before the walk: account B signed in once and waited ("Your account waits for admission by the organization owner...").
- Sentence given: "Let the person waiting in, and set up a project with you as approver and them as evidence reviewer."
- Recording: `Screen Recording 2026-11-30 at 6.42.14 PM.mov`, 111958239 bytes, SHA-256 a3aafacf32459dbd3a9841b7e91fcd47e9a8b48e76b804fbd7a9e30487e797bd, kept by Stephen in ~/daywalk-recordings (not in the repository).

## Steps (as Stephen reported them, then read back from the database)

1. Signed in as A; landed on My work.
2. My work: "Admit this person" on the waiting item. Admitted with no screen change.
3. Projects tab: project name, approver chosen as himself, "Create project".
4. Scrolled down to "Project roles"; chose B and pressed the button meant for the evidence reviewer, but the act recorded was the approver's: B was appointed approver, replacing A.
5. Corrected: A appointed approver again; B designated evidence reviewer with "Designate evidence reviewer".
6. Stopped: the project has its approver (A) and evidence reviewer (B).

Database read-back (read-only transaction through the daywalk guard's connection, times +07): project created 18:42:58 with A as approver; B appointed approver 18:43:20 (A replaced); A's membership ended 18:43:44; A appointed approver again 18:43:50; B designated evidence reviewer 18:43:53. End state: A approver and member, B evidence reviewer and member.

## Result

Completed, without guides or asking. AC-DAY-08's counts: the admission in one act on My work (no screen change); the project with approver and evidence reviewer within four more screen changes (Projects, create, the same screen scrolled). One wrong turn, corrected by the walker.

## Finding

- W1-F1: in Project roles the approver and evidence-reviewer controls sit side by side; choosing B in the approver control replaced the current approver at once, with no confirmation, and ended the former approver's membership. Stephen's words: "I did mistake ... maybe because of confusing UI/UX". To be decided after the four walks: fixed as a named task and walked again, or accepted.
