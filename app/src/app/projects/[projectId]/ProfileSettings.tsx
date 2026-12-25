"use client";
// AI profiles of this project (T-PLAN03-09; U-04, AC-06; 0100). The approver selects which enabled catalog profiles the project may
// use and names one default, which a discovery request uses; none selected means AI requests are refused, manual work unaffected.
import { useAction } from "@/ui/announce";
import { pageStateMoved } from "@/ui/outcomes";
import { Panel } from "@/ui/Panel";
export type ProfileRow = { id: string; name: string; runtime: string; model_id: string; enabled: boolean; selected: boolean; is_default: boolean };

export function ProfileSettings({ projectId, profiles, isApprover }: { projectId: string; profiles: ProfileRow[]; isApprover: boolean }) {
  const { run, busy, region } = useAction({ lead: "Not saved: ", refreshAfter: pageStateMoved });   // busy while in flight (REC-AUDIT-005 db-delivery-2#5)
  const save = (p: ProfileRow, selected: boolean, isDefault: boolean) =>
    run({ url: `/api/v1/projects/${projectId}/profiles`, stateful: true, body: { profileId: p.id, selected, isDefault } }, `${p.name}: ${selected ? (isDefault ? "selected as the default" : "selected") : "deselected"}.`);
  return (
    <Panel title="AI profiles">
      {profiles.length === 0 ? <p>No AI profile is enabled in this installation; AI assistance is off and manual work is unaffected.</p> : (
        <ul>{profiles.map((p) => <li key={p.id}>
          <strong>{p.name}</strong> <small>({p.runtime}, {p.model_id})</small>: {p.is_default ? "default" : p.selected ? "selected" : "not selected"}{!p.enabled && " — disabled by the organization owner, so requests are refused until you choose another default"}
          {isApprover && <>{" "}
            {p.enabled && !p.selected && <button disabled={busy} onClick={() => void save(p, true, false)}>Select {p.name}</button>}{" "}
            {p.enabled && !p.is_default && <button disabled={busy} onClick={() => void save(p, true, true)}>Make default</button>}{" "}
            {p.selected && <button disabled={busy} onClick={() => void save(p, false, false)}>Deselect {p.name}</button>}
          </>}
        </li>)}</ul>
      )}
      {region}
    </Panel>
  );
}
