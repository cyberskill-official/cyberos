// The example's read-only parts (T-DAY01-08; REQ-DAY-09): the stage line's text and the tables of a package, its revision and its
// delivery, drawn from the fixed sample of @/ui/example. Server-rendered markup only: no form, no control that acts, no link to a
// request route, no hook; every part carries the mark "Example, not a record".
import type { ReactNode } from "react";
import { EXAMPLE, EXAMPLE_CRITERIA, EXAMPLE_MARK, EXAMPLE_PACKAGE, type ExampleAt } from "@/ui/example";
import { revisionStatusText } from "@/ui/revisionStatus";
import { stageOf, type Stage } from "@/ui/steps";

const Mark = () => <p className="cs-alert" data-tone="warning" data-example-mark>{EXAMPLE_MARK}</p>;
const Part = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="cs-card app-flat app-panel" data-example-view><h2>{title}</h2><Mark />{children}</section>
);

/** The words the parts show at a stage (the page links the glossary terms among them to help, REQ-DAY-08). */
export function exampleWords(stage: Stage): string[] {
  const at = EXAMPLE[stage]; const s = stageOf(at.facts);
  return [s.title, s.next, ...at.revisions.map((r) => revisionStatusText(r.status)), ...EXAMPLE_CRITERIA.map((c) => c.text), ...(at.delivery ? [at.delivery.title, at.delivery.state] : [])];
}

export function ExampleStage({ stage }: { stage: Stage }) {
  const s = stageOf(EXAMPLE[stage].facts);
  return <Part title="Stage"><p className="app-stage" data-stage={s.stage}><strong>{s.title}.</strong> {s.next}</p></Part>;
}

export function ExamplePackage({ at }: { at: ExampleAt }) {
  return (
    <Part title="Package">
      <p>{EXAMPLE_PACKAGE}: external work {at.facts.authorization === "paused" ? "paused" : "allowed"}.</p>
      {at.revisions.length === 0 ? <p>No revision yet.</p>
        : <table><thead><tr><th scope="col">Revision</th><th scope="col">Status</th></tr></thead>
          <tbody>{at.revisions.map((r) => <tr key={r.id}><td>#{r.rev}</td><td>{revisionStatusText(r.status)}</td></tr>)}</tbody></table>}
    </Part>
  );
}

export function ExampleRevision({ at }: { at: ExampleAt }) {
  const r = at.revisions[0];
  return (
    <Part title="Revision">
      {!r ? <p>No revision yet: the plan is not written.</p> : <>
        <p>The plan&apos;s revision #{r.rev}: {revisionStatusText(r.status)}.</p>
        <table><thead><tr><th scope="col">Criterion</th><th scope="col">Text</th><th scope="col">Deciding check</th></tr></thead>
          <tbody>{EXAMPLE_CRITERIA.map((c) => <tr key={c.id}><td>{c.id}</td><td>{c.text}</td><td>{c.check}</td></tr>)}</tbody></table></>}
    </Part>
  );
}

/** The delivery's two parts in the order the role sees them (`arrange("delivery", ...)`, whose entries name the parts). */
export function ExampleDelivery({ at, order }: { at: ExampleAt; order: string[] }) {
  const d = at.delivery;
  const parts: Record<string, ReactNode> = d ? {
    Delivery: <section key="Delivery" data-example-part="Delivery"><h3>Delivery</h3>
      <p>{d.title}, version {d.version}: {d.state}.</p>
      <table><thead><tr><th scope="col">Criterion</th><th scope="col">Claim</th></tr></thead>
        <tbody>{d.evidence.map((e) => <tr key={e.criterion}><td>{e.criterion}</td><td>{e.result}</td></tr>)}</tbody></table></section>,
    Assessments: <section key="Assessments" data-example-part="Assessments"><h3>Assessments</h3>
      <table><thead><tr><th scope="col">Criterion</th><th scope="col">Assessment</th></tr></thead>
        <tbody>{d.evidence.map((e) => <tr key={e.criterion}><td>{e.criterion}</td><td>{e.assessment}</td></tr>)}</tbody></table></section>,
  } : {};
  return <Part title="Delivery">{d ? order.map((p) => parts[p]) : <p>No delivery yet.</p>}</Part>;
}
