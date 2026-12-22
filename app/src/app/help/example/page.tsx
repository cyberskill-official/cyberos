import Link from "next/link";
import { currentUserId } from "@/db/server";
import { frameData } from "@/ui/load";
import { Gate, Shell } from "@/ui/Shell";
import { Term } from "@/ui/Term";
import { OWN_MODULE_SCREEN } from "@/ui/terms";
import { termUses } from "@/ui/terms";
import { STAGES, primaryAction, stageOf, type Stage } from "@/ui/steps";
import { ROLES, arrange, type RoleId } from "@/ui/roles";
import { EXAMPLE, EXAMPLE_ACTORS, EXAMPLE_MARK } from "@/ui/example";
import { ExampleDelivery, ExamplePackage, ExampleRevision, ExampleStage, exampleWords } from "@/ui/ExampleView";
import { offScreen } from "@/ui/ModuleOff";
export const dynamic = "force-dynamic";

// The example (T-DAY01-08; REQ-DAY-09, AC-DAY-06, AC-77 example part; plan §19 "Help and example"): `/help/example?stage=&role=`
// shows the fixed sample of @/ui/example at one stage as one role sees it, through the read-only parts of @/ui/ExampleView, each
// marked "Example, not a record", and states the role's primary action there as text (PRIMARY_ACTIONS: on the package, the stage's
// action for the viewer who is the stage's actor, none for another). The delivery's parts are in the role's order (arrange), as on
// the delivery screen: the assessments first for the evidence reviewer. For every signed-in person, admitted or not; signed out, the
// sign-in screen. No form, no request route, no hook: the only links are to other stages and roles of the example and to help.

export default async function Example({ searchParams }: { searchParams?: Promise<{ stage?: string | string[]; role?: string | string[]; signin?: string | string[] }> }) {
  const moduleOff = await offScreen("/help/example"); if (moduleOff) return moduleOff;   // the module gate, after sign-in and before any read (T-MOD01-03)
  const actorId = await currentUserId();
  const q = (await searchParams) ?? {};
  if (!actorId) return <Gate state="signed-out" signin={typeof q.signin === "string" ? q.signin : undefined} />;
  const frame = await frameData();
  const stage = (typeof q.stage === "string" && Object.hasOwn(EXAMPLE, q.stage) ? q.stage : Object.keys(STAGES)[0]) as Stage;
  const role = ROLES.find((r) => r.id === q.role) ?? ROLES[0];
  const s = stageOf(EXAMPLE[stage].facts);
  const takes = !!s.actor && (EXAMPLE_ACTORS[role.id as RoleId] ?? []).includes(s.actor);
  const action = primaryAction("package", "member", takes ? "the stage's actor" : "another person takes the next step") && s.action;
  const href = (st: string, r: string) => `/help/example?stage=${st}&role=${r}`;
  const words = termUses([role.words, ...exampleWords(stage)].join(" "));
  return (
    <Shell frame={frame}>
      <h1>Example package</h1>
      <p data-purpose>A fixed example of one package at one stage, as one role sees it; nothing on this page is a record or sends anything.</p>
      <p className="cs-alert" data-tone="warning" data-example-mark>{EXAMPLE_MARK}</p>
      <nav aria-label="Example stage"><ol>{Object.entries(STAGES).map(([id, st]) =>
        <li key={id}><Link href={href(id, role.id)} aria-current={id === stage ? "page" : undefined}>{st.title}</Link></li>)}</ol></nav>
      <nav aria-label="Example role"><ul className="app-inline">{ROLES.map((r) =>
        <li key={r.id}><Link href={href(stage, r.id)} aria-current={r.id === role.id ? "page" : undefined}>{r.words}</Link></li>)}</ul></nav>
      {words.length > 0 && <p>The words used here: {words.map((w, i) => <span key={w}>{i ? ", " : ""}<Term offered={OWN_MODULE_SCREEN}>{w}</Term></span>)}. <Link href={`/help?stage=${stage}#stage-${stage}`}>This stage in the journey</Link>.</p>}
      <p data-example-action>Seen as {role.words}: {action ? `your main action at this stage is “${action}”.` : `nothing is yours to do at this stage${s.actor ? `; the ${s.actor} takes the next step` : ""}.`}</p>
      <ExampleStage stage={stage} />
      <ExamplePackage at={EXAMPLE[stage]} />
      <ExampleRevision at={EXAMPLE[stage]} />
      <ExampleDelivery at={EXAMPLE[stage]} order={arrange("delivery", [role.id]).upFront} />
    </Shell>
  );
}
