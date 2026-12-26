"use client";
import { useId, useState } from "react";
import { CLASSES, ELIG } from "@/domain/source";
import { ELIGIBILITY_TEXT } from "@/ui/storedWords";
import { useAction } from "@/ui/announce";
import { ENDED_TEXT_KEPT } from "@/ui/refusal";
import { Panel } from "@/ui/Panel";
import { PRIMARY } from "@/ui/primary";
type Current = { unit: string; classification: string; eligibility: string };
/** The version a re-record starts from: the unit's current classification and eligibility, so a member editing a generated unit's
 *  rationale keeps it generated instead of taking it out of generated scope, which only the approver may (REQ-SRC-08). */
export const startingVersion = (units: Current[], name: string) => {
  const u = units.find((x) => x.unit === name.trim()); return u && { classification: u.classification, eligibility: u.eligibility };
};
/** The classifications the control offers for the chosen unit: every one, except that a member who is not the current approver
 *  re-recording a unit whose current version is generated is offered only generated (REQ-SRC-08; the route refuses the rest). */
export const classOptions = (units: Current[], name: string, isApprover: boolean): readonly string[] =>
  !isApprover && startingVersion(units, name)?.classification === "generated" ? ["generated"] : CLASSES;
/** The classifications that take a unit out of generated scope: every one but generated, and the approver chooses (REQ-SRC-08). */
export const LEAVING_CLASSES: readonly string[] = CLASSES.filter((c) => c !== "generated");
/** The request that records the next version of a unit; both controls of this screen send it to the one route. */
export const unitCall = (projectId: string, unit: string, classification: string, rationale: string, eligibility: string) =>
  ({ url: `/api/v1/projects/${projectId}/coverage`, key: "coverage", body: { unit, classification, rationale, eligibility } });
/** Beside a unit that Gate 2 counts as generated scope: the approver records its next version with another classification
 *  (REQ-SRC-08, AC-95). No classification is chosen beforehand, and record_coverage_unit decides who may record it. */
export function LeaveGeneratedScope({ projectId, unit }: { projectId: string; unit: Current }) {
  const [cls, setCls] = useState(""); const [why, setWhy] = useState("");
  const { run, busy, region } = useAction({ lead: "Not recorded: ", ended: ENDED_TEXT_KEPT });
  return (
    <details><summary>Take out of generated scope</summary>
      <p>This records a new version of the unit. From then on, a change of the unit needs no regeneration proof at delivery acceptance (Gate 2). The history is kept.</p>
      <select aria-label={`New classification of ${unit.unit}`} value={cls} onChange={(e) => setCls(e.target.value)}>
        <option value="">Choose a classification</option>{LEAVING_CLASSES.map((c) => <option key={c}>{c}</option>)}</select>{" "}
      <input aria-label={`Rationale for taking ${unit.unit} out of generated scope`} value={why} onChange={(e) => setWhy(e.target.value)} placeholder="rationale" className="app-w-md" />{" "}
      <button aria-label={`Record ${unit.unit} as not generated`} disabled={busy || !cls || !why.trim()} onClick={() => void run(unitCall(projectId, unit.unit, cls, why, unit.eligibility), "Recorded.",
        { onOk: () => { setCls(""); setWhy(""); } })}>Record the new classification</button>
      {region}
    </details>
  );
}
export function CoverageActions({ projectId, units, isApprover, primary = false }: { projectId: string; units: Current[]; isApprover: boolean; /** the screen's one primary act (F-UX-02) */ primary?: boolean }) {
  const listId = useId(); const [unit, setUnit] = useState(""); const [cls, setCls] = useState("transitional"); const [why, setWhy] = useState(""); const [elig, setElig] = useState("eligible");
  const { run, busy, region } = useAction({ lead: "Not recorded: ", ended: ENDED_TEXT_KEPT });   // busy while in flight (REC-AUDIT-005 db-delivery-2#5)
  const options = classOptions(units, unit, isApprover);
  return (
    <Panel title="Record or update a unit">
      <p>Each change is a new version; the history is kept.</p>
      <p><input aria-label="Unit (path or component)" list={listId} value={unit} placeholder="path or component" className="app-w-md"
          onChange={(e) => { setUnit(e.target.value); const v = startingVersion(units, e.target.value); if (v) { setCls(v.classification); setElig(v.eligibility); } }} />
        <datalist id={listId}>{units.map((u) => <option key={u.unit} value={u.unit} />)}</datalist>{" "}
        <select aria-label="Classification" value={cls} onChange={(e) => setCls(e.target.value)}>{options.map((c) => <option key={c}>{c}</option>)}</select>{" "}
        <select aria-label="Eligibility" value={elig} onChange={(e) => setElig(e.target.value)}>{ELIG.map((c) => <option key={c} value={c}>{ELIGIBILITY_TEXT[c]}</option>)}</select></p>
      {options.length === 1 && <p><small>This unit is generated; only the approver takes a unit out of generated scope.</small></p>}
      <div><input aria-label="Rationale" value={why} onChange={(e) => setWhy(e.target.value)} placeholder="rationale" className="app-w-md" />{" "}
        <button disabled={busy || !unit.trim() || !why.trim()} {...(primary ? PRIMARY : {})} onClick={() => void run(unitCall(projectId, unit, cls, why, elig), "Recorded.",
          { onOk: () => { setUnit(""); setWhy(""); } })}>Record the unit</button></div>
      {region}
    </Panel>
  );
}
