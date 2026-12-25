// The glossary (plan §16, REQ-UI-05 (1); DEC-248: declared once). Every screen takes its terms from here, and the wording
// checks (tests/ui/wording on the source, e2e/support/wording on every screen reached) read the same list. Names change on
// screen only, never in a record, an export, a route or a file.

export type Term = {
  /** The term as a screen shows it. */
  term: string;
  /** One sentence, shown where a screen first uses the term. */
  explain: string;
  /** Words a screen no longer shows for this thing (case-insensitive, whole words). */
  replaces?: string[];
  /** Other shown forms that contain a replaced word and are allowed (the gates' buttons, the plain name with its number). */
  forms?: string[];
  /** For a gate: the plain names a replaced number may stand beside (REQ-UI-05 (1)): "Gate 1" is allowed when one of these comes
   *  just before it in the same sentence, as in "plan approval, Gate 1". */
  beside?: string[];
  /** The sentence while what the full one names is not offered (review round 2, L1): `explain` is shown while the address `unless`
   *  is offered, this one otherwise. Chosen from the server's module states by the caller (explainOf), never by the term. */
  alone?: { explain: string; unless: string };
};

export const TERMS: Term[] = [
  // kept names, each with its sentence
  { term: "Draft", explain: "Free text a member writes and edits before it becomes a plan." },
  { term: "Package", explain: "One piece of work, from its plan to its accepted delivery." },
  { term: "Revision", explain: "One fixed version of a package's plan; a change is always a new revision." },
  { term: "Delivery", explain: "What was built for a package, with its evidence, submitted for acceptance." },
  { term: "Version", explain: "One submission of a delivery; a new submission is a new version and the earlier ones stay." },
  { term: "Project approver", explain: "The person who approves a project's plans and accepts its deliveries." },
  { term: "Evidence reviewer", explain: "The person who assesses a delivery's evidence before it can be accepted." },
  { term: "Organization owner", explain: "The person who admits people, creates projects and names their approvers.", replaces: ["S", "release authority"],
    // the core-only form, while the Projects tab (SDD's) is not offered (T-MOD01-03, review round 2, L1): the term is SDD's and
    // listed in help only while SDD is on, but the organization owner's role stays in help's roles part, which is the core's, and in
    // My work's setup part, both of which take the role's sentence from here (roleSentence; review round 4, M-1)
    alone: { explain: "The person who admits people to the organization and ends their admission, keeps its settings and switches its modules on or off.",
      unless: "/admin?tab=projects" } },
  { term: "Rule override", explain: "A recorded decision to set one rule aside, shown wherever it applies and never silent." },
  // the roles' and the team-size rules' terms (REQ-DAY-01, REQ-DAY-02; T-DAY01-01)
  { term: "Member", explain: "A person assigned to a project, who writes its drafts, plans and deliveries." },
  { term: "Reviewer of the approver's work", explain: "A member other than the project approver who reviews what the approver contributed before the approver decides on it." },
  { term: "Independent review", explain: "On a project of one person, a review by an agent or someone outside the project, recorded before each gate in place of a second member." },
  { term: "Full separation", explain: "Three or more people, or the organization owner's setting: the approver, the evidence reviewer and the author are different people." },
  // changed on screen
  { term: "My work", explain: "What waits on you, what is in progress, and what others recorded on your work.", replaces: ["Where you left off"] },
  { term: "Plan approval (Gate 1)", explain: "The project approver's decision that a revision's plan may be built.", replaces: ["Gate 1"],
    forms: ["Approve this plan"], beside: ["plan approval", "approve this plan"] },
  { term: "Delivery acceptance (Gate 2)", explain: "The project approver's decision that a delivery meets its plan.", replaces: ["Gate 2"],
    forms: ["Accept this delivery"], beside: ["delivery acceptance", "accept this delivery"] },
  { term: "External work", explain: "Whether work on this package may be handed to people or agents outside the app: allowed or paused.",
    replaces: ["Authorization: active", "Authorization: paused", "Authorization history"] },
  { term: "Confirm this workstation (attestation)", explain: "Recording that this workstation runs the connector as set up, so AI work may use it.",
    replaces: ["Attest"] },
  { term: "Fingerprint", explain: "A code computed from a record's exact content; it changes when one character changes.", replaces: ["digest"] },
  { term: "Handoff for a coding agent", explain: "A package's approved tasks exported for a coding agent to work on.", replaces: ["Agent handoffs"] },
  { term: "Toolkit export", explain: "A revision written out in the files a coding toolkit reads.", replaces: ["Toolkit projection"] },
  { term: "My workstation", explain: "Connecting your own computer so AI work can run on it.", replaces: ["Workstation connections"] },
  { term: "My AI keys", explain: "Your own provider keys for the AI profiles where the organization owner allows them; they are never shown again once saved." },
  { term: "Organization", explain: "The organization owner's administration: people, projects, AI, maintenance and modules.", replaces: ["Organization administration"] },
];

/** Nothing offered: the default where a caller passes no `offered`, so a term or role left without the server's states is said in its
 *  core-only form (fail closed; T-MOD01-08 audit, L-6). */
export const NOTHING_OFFERED = (_href: string): boolean => false;
/** Everything offered: for a switchable module's own screen alone, which is shown only while that module is on. */
export const OWN_MODULE_SCREEN = (_href: string): boolean => true;
/** The sentence a screen shows for a term: its core-only form while the address that form names is not offered (`offered`, the page
 *  loader's, read from the server's module states), its full one otherwise. Left out, nothing is offered. */
export const explainOf = (t: Term, offered: (href: string) => boolean = NOTHING_OFFERED): string =>
  t.alone && !offered(t.alone.unless) ? t.alone.explain : t.explain;

/** Button names of one word that are clear on their own (REQ-UI-05 (3)); any other button names its act and its object. */
export const SHORT_BUTTONS = ["Save", "Cancel", "Close", "Download", "Copy", "Remove", "Retry"] as const;

/** Values a person must read, copy or compare to act (REQ-UI-05 (4)): an element carrying this attribute may show a digest,
 *  an identifier or a code outside expandable detail. Its value names the case. */
export const SHOWN_VALUE_ATTR = "data-shown-value";
export const SHOWN_VALUES = ["pairing code", "command", "stale subject", "subject to approve", "subject to override", "subject to review", "package identifier"] as const;

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// the role letter "S" in its possessive form too ("S's approval"), as the other terms match their plural (ux01-02 review)
const wordOf = (r: string) => (r === "S" ? /(?<![\w.'’-])S(?:['’]s)?(?![\w'’-])/ : new RegExp(`(?<![\\w-])${esc(r)}s?(?![\\w-])`, "i"));
/** Replaced terms found in shown text, after removing the allowed shown forms that contain one (the gates' names and their
 *  buttons), without regard to case. Whole words, a plural included; the role letter "S" is matched case-sensitively. */
export function replacedTerms(text: string, terms: Term[] = TERMS): string[] {
  const replaced = terms.flatMap((x) => x.replaces ?? []);
  const allowed = terms.flatMap((x) => [x.term, ...(x.forms ?? [])]).filter((f) => replaced.some((r) => wordOf(r).test(f))).sort((a, b) => b.length - a.length);
  let t = text;
  for (const f of allowed) t = t.replace(new RegExp(esc(f), "gi"), " ");
  // a gate's number beside its plain name: in the same clause (no . ; ! ? between) and close to it (at most 50 characters)
  for (const x of terms) for (const r of x.beside ? x.replaces ?? [] : [])
    for (const b of x.beside!) t = t.replace(new RegExp(`(${esc(b)}[^.;!?]{0,50}?)${esc(r)}`, "gi"), "$1 ");
  return replaced.filter((r) => wordOf(r).test(t));
}

/** A sentence that a toolkit adapter wrote (a probe's reason, a diagnostic), in the words of the screens: the stored text keeps
 *  "digest", and a screen says "fingerprint". */
export const adapterWords = (sentence: string) => sentence.replace(/\bdigest\b/g, "fingerprint");

/** The stable anchor of a term's entry in help (`#term-<id>`; REQ-DAY-07, REQ-DAY-08): lower case, each run of other characters
 *  one hyphen ("Plan approval (Gate 1)" gives "plan-approval-gate-1"). */
export const termId = (term: string) => term.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
/** The address of a term's entry in help, the target of its first use on a screen (the Term component). */
export const termHref = (term: string) => `/help#term-${termId(term)}`;
/** The glossary terms a text uses, each with where its first whole-word use starts, matched as written (case-sensitive, so a
 *  record's own name in other case is not taken for a term); a longer term is read before a shorter one it contains, so
 *  "Organization owner" is not also a use of "Organization" (REQ-DAY-08; the wording check of plan §6 row 70). */
export function termUses(text: string, terms: Term[] = TERMS): string[] {
  let t = text; const out: string[] = [];
  for (const x of [...terms].sort((a, b) => b.term.length - a.term.length)) {
    const re = new RegExp(`(?<![\\p{L}\\p{N}])${esc(x.term)}(?![\\p{L}\\p{N}])`, "gu");
    if (re.test(t)) { out.push(x.term); t = t.replace(re, (m) => " ".repeat(m.length)); }
  }
  return out;
}
