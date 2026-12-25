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
        <button disabled={busy || !unit.trim() || !why.trim()} {...(primary ? PRIMARY : {})} onClick={() => void run({ url: `/api/v1/projects/${projectId}/coverage`, key: "coverage", body: { unit, classification: cls, rationale: why, eligibility: elig } }, "Recorded.",
          { onOk: () => { setUnit(""); setWhy(""); } })}>Record the unit</button></div>
      {region}
    </Panel>
  );
}
