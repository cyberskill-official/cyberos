# Guide — project member

You are an admitted user assigned to a project. You see and edit only projects you are a member of (C-07).

**Where you work in the app**
- **My work** (`/`) — what waits on you (*your turn*), approved work to hand off or deliver (*in progress*), and what others recorded on your work (*for your information*), one sentence per item; the first item of your turn is the main button. Below, your projects with your last actions.
- **Project** — five tabs: **Work** (drafts and packages, each package with its stage and next step; "Start a draft"), **Capabilities and releases**, **Coverage**, **People and settings**, **Records**.
- **Draft** — two tabs under the draft's name: **Write** and **Discover**. On Write, "Save" the text; "Make a package from this draft" takes a package title and becomes the main button once the draft has content (the package's first revision opens filled from the draft for you to review and create); when someone saved a newer version while you edited, the conflict view keeps both versions: re-apply yours on top of the current one, or continue from the current one.
- **Discover** — "Start a discovery", then guided questions one at a time, with visible assumptions you confirm or retract. Apply a proposal to the draft only after reading it; AI never changes an approval (C-08). "Selected context" shows exactly what is sent to an AI profile.
- **Package** — the stage line says what happens next and who does it; four tabs: **Plan** (revisions, "Write a new revision"), **Work** (handoff for a coding agent, progress, external work), **Deliveries**, **History**.
- **Revision** — "Before approval": declare who contributed ("Declare the contribution"), then "Mark ready for plan approval (Gate 1)" when the criteria have deciding checks. The project approver decides at plan approval (Gate 1).
- **Delivery** — after plan approval (Gate 1), "Submit a delivery" in five numbered parts: the result of implementation against the exact approved revision: output reference and digest, declarations of contributors, and evidence per criterion (check reference, result, observed time). A new version of a delivery never inherits the old one's assessments.
- **Progress** — "Report the progress" on the package's Work tab; progress is a report, never acceptance (C-15).
- **Exports** — the task bundle on the approved revision, the handoff for a coding agent on the package's Work tab, the complete project archive on the project's Records tab (the project approver's).
- **Notes** (`/notes`; REQ-NOTE-01, REQ-NOTE-02) - a note says what to improve in a module of CyberOS. The current members of the project that you choose read it. Only the organization owner reads a note with no project, so you do not see such a note after you write it. An agent can write a note and make its preview, but only a signed-in person can send it. To send, select the note and press "Make the preview": you see the exact text that leaves, and each line that is flagged: a possible secret, project content, or a character that can hide text. The preview also counts the characters that draw nothing. They stop no send, because an emoji and the text of some languages need them. Nothing is sent while a line is flagged: edit the note and make the preview again. After "Send this text", open the prefilled issue with your own account, or save the export file. If the page is not found, your account has no access to that repository: save the export file and send it to your supplier. "Sent" means that you took the text here. It does not mean that the issue is filed. A sent note cannot change, and no note can be deleted: to correct a sent note, write a new one.

**Who counts (REQ-TEAM-01, REQ-TEAM-09)** — the review rules depend on how many people count for a package. They are the humans who were members of the project at any time since the package began, current or former, and the humans declared on its revisions (contributors) or delivery versions (contributors and operators), member or not. Never counted: an agent or a tool, the independent reviewer, and anyone never a member and never declared; the organization owner and a rule-override holder count as anyone does: when they are or were members, or when they are declared on its revisions or delivery versions. One counted person is the *one person* case, two the *two people* case, three or more *full separation*, which also applies on every project while the organization owner requires full separation. Removing people never lowers the case of a package that already exists.
- The project's **People and settings** tab states it in the statement of who counts, above the project's approver and members: how many people count on the project now, the case, and what each gate needs and from whom. Below it, each package whose case is higher is listed with its case and the reason (for example "2 former members still count").
- A gate blocked by one of these rules says which rule and who can clear it, in plain words, with its code in the detail.

**What you record in the repository** (when you work there): progress rows in `sdd/records/progress.md`, never decisions; see [agent.md](agent.md) for the row conventions.

## My AI keys

Where the organization owner allows it for a cloud AI profile, you may use your own provider key for your requests on that
profile: open **My AI keys** in the frame (it appears only while at least one enabled profile allows member keys). For each such
profile, type your key into the password field and press "Save key"; the field is cleared and the key is never shown again, to
you or anyone: the screen shows only that a key exists, its profile, its provider, its state and when you saved it, and your own
history of saves and removals. "Replace key" puts a new one in its place for the requests you send from then on; "Remove key"
deletes it.

- **Who pays.** Requests on your own key are paid by you, under your provider account's own settings for training and
  retention, which the organization does not check; they do not count against the shared allowance. Without your own key, your
  requests on that profile use the organization's key, if it has one.
- **A key the provider refuses** is marked "not accepted by the provider"; your requests on it are refused until you replace or
  remove it. The organization's key is never used in its place.
- **Removal by others.** Your keys are removed if the organization owner withdraws member keys for the profile, removes your key
  (for example after a suspected compromise), or ends your admission; your history says which. A key never moves to another
  person or profile, and nobody can read it back.

## First day (SDD-DAY-01)

- **Your roles** — My work opens with this panel. For each of your projects it names your roles in words, each with one sentence, who
  holds the other roles (the project approver and the evidence reviewer by name, or that none is designated, or that a project of one
  person needs no evidence reviewer), and "Your next step": the first item of your turn there, or "Nothing waits on you in this
  project." A project's part stays open until your first recorded action in it, then folds; it is never removed.
- **The count** — the frame shows beside My work how many items wait in your turn, and the browser tab's title starts with the same
  number, "(0)" included. It refreshes every minute while the page is visible; when it cannot be read it says "not known".
- **More** — tabs your role does not use on day one sit behind one "More" on the same screen: on a project Capabilities and releases,
  Coverage, People and settings and Records; on a package History; on a draft Discover while AI is off; in the frame My workstation
  until a workstation profile is selected in one of your projects. A link to such a tab opens with "More" expanded on it. Nothing is
  removed: every act is at most one click further.
- **Email notices** — under Your roles: "Turn email notices off" (or on). On by default. An email goes out only when more things wait than at the count it kept, and it says only how many. A notice held back by the hourly limit does not change that count. The setting also turns off the email about override acts that no person approved at the time. The organization owner gets this email. The person who approved the override right of an agent that runs unattended also gets it, for the acts of that agent. You get each of the two emails at most once an hour. While the organization has no verified mail settings the screen says "Email is not set up for this organization." and nothing is sent.
- **While SDD is off**: My AI keys and the email notice control of My work are not available. Open **My account** (your account name in the frame) to remove an AI key of yours or to turn your email notices off.
- **Help** — the "Help" link in the frame opens one page: the glossary, the journey (the nine stages and who acts at each) and the
  roles. The stage line on a package links to its stage there, and a screen's first use of a term links to the term. From the journey,
  the example shows a sample package at each stage as each role would see it, marked "Example, not a record"; nothing on it sends a
  request.
