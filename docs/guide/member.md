# Guide — project member

You are an admitted user assigned to a project. You see and edit only projects you are a member of (C-07).

**Where you work in the app**
- **My work** (`/`) — what waits on you (*your turn*), approved work to hand off or deliver (*in progress*), and what others recorded on your work (*for your information*), one sentence per item; the first item of your turn is the main button. Below, your projects with your last actions.
- **Project** — five tabs: **Work** (drafts and packages, each package with its stage and next step; "Start a draft"), **Capabilities and releases**, **Coverage**, **People and settings**, **Records**.
- **Draft** — two tabs under the draft's name: **Write** and **Discover**. On Write, "Save" the text, and once it has content, "Make a package from this draft" (the package's first revision opens filled from the draft for you to review and create); when someone saved a newer version while you edited, the conflict view keeps both versions: re-apply yours on top of the current one, or continue from the current one.
- **Discover** — "Start a discovery", then guided questions one at a time, with visible assumptions you confirm or retract. Apply a proposal to the draft only after reading it; AI never changes an approval (C-08). "Selected context" shows exactly what is sent to an AI profile.
- **Package** — the stage line says what happens next and who does it; four tabs: **Plan** (revisions, "Write a new revision"), **Work** (handoff for a coding agent, progress, external work), **Deliveries**, **History**.
- **Revision** — "Before approval": declare who contributed ("Declare the contribution"), then "Mark ready for plan approval (Gate 1)" when the criteria have deciding checks. The project approver decides at plan approval (Gate 1).
- **Delivery** — after plan approval (Gate 1), "Submit a delivery" in five numbered parts: the result of implementation against the exact approved revision: output reference and digest, declarations of contributors, and evidence per criterion (check reference, result, observed time). A new version of a delivery never inherits the old one's assessments.
- **Progress** — "Report the progress" on the package's Work tab; progress is a report, never acceptance (C-15).
- **Exports** — the task bundle on the approved revision, the handoff for a coding agent on the package's Work tab, the complete project archive on the project's Records tab (the project approver's).

**Who counts (REQ-TEAM-01, REQ-TEAM-09)** — the review rules depend on how many people count for a package. They are the humans who were members of the project at any time since the package began, current or former, and the humans declared on its revisions (contributors) or delivery versions (contributors and operators), member or not. Never counted: an agent or a tool, the independent reviewer, and anyone never a member and never declared; the organization owner and a rule-override holder count only when they are or were members. One counted person is the *one person* case, two the *two people* case, three or more *full separation*, which also applies on every project while the organization owner requires full separation. Removing people never lowers the case of a package that already exists.
- The project's **People and settings** tab states it under "Who counts on <project>": how many people count on the project now, the case, and what each gate needs and from whom. Below it, each package whose case is higher is listed with its case and the reason (for example "2 former members still count").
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

