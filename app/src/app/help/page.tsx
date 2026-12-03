import Link from "next/link";
import { currentUserId } from "@/db/server";
import { MODULES, offeredIn } from "@/domain/modules";
import { helpTerms } from "@/ui/help";
import { frameData, hiddenWhy, moduleStatesNow } from "@/ui/load";
import { Gate, Shell } from "@/ui/Shell";
import { explainOf, termId } from "@/ui/terms";
import { PRIMARY_ACTIONS, QUEUE_GROUPS, QUEUE_KINDS, STAGES, type Screen } from "@/ui/steps";
// a role's sentence is its glossary term's (roleSentence; tests/ui/roles holds every role's term in the glossary)
import { ROLES, coreOnly, layoutOf, roleDoes, roleSentence, type LayoutScreen } from "@/ui/roles";
import { ModuleOffStatement, offScreen } from "@/ui/ModuleOff";
export const dynamic = "force-dynamic";

// Help (T-DAY01-07; REQ-DAY-07, REQ-DAY-08; plan §19 "Help and example"): one page in three parts, each generated from the
// declarations the screens use, so help cannot say what the screens do not and a term, stage or role added to a declaration
// appears here with no other edit: the glossary (TERMS, anchors #term-<id>), the journey (STAGES with their actors as a plain
// stepper, `?stage=<id>` marking the current one, then QUEUE_KINDS and PRIMARY_ACTIONS; anchors #stage-<id>) and the roles
// (ROLES and ROLE_LAYOUT through layoutOf; anchors #role-<id>). For every signed-in person, admitted or not; signed out, the sign-in screen. It
// reads only the frame's values and writes nothing, on the server or in the browser. The glossary lists the terms of each module
// that is on, read from the module declaration (T-MOD01-01; REQ-MOD-02, AC-MOD-01): every term is SDD's, so while SDD is off it
// lists none. The page's frame and its roles part are the core's (REQ-MOD-02), so the organization owner's role stays described.

/** Each screen of the primary-action table in words (a screen added to `Screen` must be named here: the type says so). */
const SCREEN: Record<Screen, string> = {
  "sign-in": "Sign in", "my-work": "My work", project: "Project", draft: "Draft", discovery: "Discovery", package: "Package",
  revision: "Revision", submit: "Submit a delivery", delivery: "Delivery", capabilities: "Capabilities and releases", coverage: "Coverage",
  "my-workstation": "My workstation", "my-ai-keys": "My AI keys", organization: "Organization",
};
const LAYOUT: Record<LayoutScreen, string> = {
  frame: "The frame", project: "Project", draft: "Draft", package: "Package", delivery: "Delivery", organization: "Organization",
};
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export default async function Help({ searchParams }: { searchParams?: Promise<{ stage?: string | string[]; signin?: string | string[] }> }) {
  const moduleOff = await offScreen("/help"); if (moduleOff) return moduleOff;   // the module gate, after sign-in and before any read (T-MOD01-03)
  const actorId = await currentUserId();
  const q = (await searchParams) ?? {};
  if (!actorId) return <Gate state="signed-out" signin={typeof q.signin === "string" ? q.signin : undefined} />;
  // the states read once (DEC-248 clause 2): help's terms, its example links and the frame's entries all use this read
  const states = await moduleStatesNow();
  const frame = await frameData(states);
  const terms = helpTerms(states);
  // a term's or a role's core-only form while what its full one names is not offered, from the same read (review round 2, L1)
  const offer = (href: string) => offeredIn(states, href);
  const current = typeof q.stage === "string" && Object.hasOwn(STAGES, q.stage) ? q.stage : null;
  // the journey belongs to the module of help's example (REQ-MOD-02 gives both to SDD): listed only while that module is on, as its
  // terms are; a role is listed while its glossary term is (every role's sentence is its term's), or while it is in its core-only
  // form, which the roles part, the core's, describes whatever the states (T-MOD01-03, review round 1, L1; review round 4, M-1)
  const journeyModule = MODULES.find((m) => m.screens.includes("/help/example"));
  const journeyHidden = journeyModule?.switchable ? hiddenWhy(states, journeyModule) : null;
  const journey = journeyHidden === null;
  const roles = ROLES.filter((r) => terms.some((t) => t.term === r.term) || coreOnly(r, offer));
  // a module whose state could not be read is treated as off (shownState); help says so, and lists the others as read. Off or
  // unread is decided by hiddenWhy, as on every other screen (review round 4, L-2)
  const failed = MODULES.some((m) => m.switchable && hiddenWhy(states, m)?.why === "unread");
  const unread = failed ? <p>Which modules are on could not be read just now, so what belongs to them is not shown; try again shortly.</p> : null;
  // the purpose line names only the parts the page shows (review round 4, L-3)
  const parts = [terms.length > 0 && "the words the screens use", journey && "the stages a package goes through with who acts at each",
    roles.length > 0 && "what each role does"].filter((x): x is string => !!x);
  const purpose = parts.length === 0 ? "What each part describes, once the modules that give it are on."
    : cap(parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")}${parts.length > 2 ? "," : ""} and ${parts[parts.length - 1]}`) + ".";
  return (
    <Shell frame={frame}>
      <h1>Help</h1>
      <p data-purpose>{purpose}</p>

      <section aria-labelledby="help-glossary">
        <h2 id="help-glossary">Glossary</h2>
        {failed ? <p>Which modules are on could not be read just now, so their terms are not listed; try again shortly.</p>
          : terms.length === 0 ? <p>No term is listed while the modules that give the terms are off.</p> : null}
        <dl>{terms.map((t) => <div key={t.term} id={`term-${termId(t.term)}`}><dt><strong>{t.term}</strong></dt><dd>{explainOf(t, offer)}</dd></div>)}</dl>
      </section>

      <section aria-labelledby="help-journey">
        <h2 id="help-journey">The journey</h2>
        {journeyHidden ? <ModuleOffStatement module={journeyHidden.module} unread={journeyHidden.why === "unread"} /> : <>
        <p>A package moves through these stages in this order; each says what happens next and who acts.</p>
        <ol className="cs-stepper" data-orientation="vertical">
          {Object.entries(STAGES).map(([id, s]) => (
            <li key={id} id={`stage-${id}`} className="cs-stepper-step" data-status={id === current ? "current" : undefined} aria-current={id === current ? "step" : undefined}>
              <span className="cs-stepper-bar" aria-hidden="true" />
              <span className="cs-stepper-title">{s.title}</span>
              <span className="cs-stepper-description">{s.next} {s.actor ? `Who acts: the ${s.actor}.` : "Nobody needs to act."} {offeredIn(states, `/help/example?stage=${id}`) && <Link href={`/help/example?stage=${id}`}>See the example at this stage</Link>}</span>
            </li>))}
        </ol>
        <h3>What waits on My work</h3>
        <dl>{QUEUE_GROUPS.map((g) => <div key={g}><dt>{cap(g)}</dt><dd><ul>{Object.entries(QUEUE_KINDS).filter(([, k]) => k.group === g).map(([kind, k]) => <li key={kind}>{k.act}</li>)}</ul></dd></div>)}</dl>
        <h3>Main action per screen</h3>
        <table>
          <thead><tr><th scope="col">Screen</th><th scope="col">Who</th><th scope="col">When</th><th scope="col">Main action</th></tr></thead>
          <tbody>{PRIMARY_ACTIONS.map((r, i) => <tr key={i}><td>{SCREEN[r.screen]}</td><td>{cap(r.viewer)}</td><td>{cap(r.when)}</td><td>{r.action ?? "None in this state"}</td></tr>)}</tbody>
        </table>
        </>}
      </section>

      <section aria-labelledby="help-roles">
        <h2 id="help-roles">The roles</h2>
        {roles.length === 0 ? (unread ?? <p>No role is described while the modules that give the roles are off.</p>) : null}
        <dl>{roles.map((r) => { const up = Object.entries(layoutOf(r, offer)) as Array<[LayoutScreen, string[]]>;
          return <div key={r.id} id={`role-${r.id}`}><dt><strong>{r.words}</strong></dt><dd>
            <p>{roleSentence(r, offer)} {roleDoes(r, offer)}</p>
            <p>{up.length ? `Shown first: ${up.map(([s, e]) => `${LAYOUT[s] ?? s}: ${e.join(", ")}`).join("; ")}. The rest is behind More on the same screen.`
              : "Shows what the person's other roles show."}</p>
          </dd></div>; })}</dl>
      </section>
    </Shell>
  );
}
