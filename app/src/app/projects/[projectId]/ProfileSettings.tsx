"use client";
// AI profiles of this project (T-PLAN03-09; U-04, AC-06; 0100). The approver selects which enabled catalog profiles the project may
// use and names one default, which a discovery request uses; none selected means AI requests are refused, manual work unaffected.
import { useRouter } from "next/navigation";
import { api, rid } from "@/ui/api";
import { useActionStatus } from "@/ui/announce";
import { Panel } from "@/ui/Shell";
import { refusal } from "@/ui/refusal";
export type ProfileRow = { id: string; name: string; runtime: string; model_id: string; enabled: boolean; selected: boolean; is_default: boolean };

export function ProfileSettings({ projectId, profiles, isApprover }: { projectId: string; profiles: ProfileRow[]; isApprover: boolean }) {
  const router = useRouter(); const s = useActionStatus(router);
  async function save(p: ProfileRow, selected: boolean, isDefault: boolean) {
    s.begin();
    const r = await api(`/api/v1/projects/${projectId}/profiles`, { profileId: p.id, selected, isDefault, requestId: rid() });
    if (r.ok) s.say(`${p.name}: ${selected ? (isDefault ? "selected as the default" : "selected") : "deselected"}.`, { refresh: true });
    else s.fail(refusal(r, "Not saved: "));
  }
  return (
    <Panel title="AI profiles">
      {profiles.length === 0 ? <p>No AI profile is enabled in this installation; AI assistance is off and manual work is unaffected.</p> : (
        <ul>{profiles.map((p) => <li key={p.id}>
          <strong>{p.name}</strong> <small>({p.runtime}, {p.model_id})</small>: {p.is_default ? "default" : p.selected ? "selected" : "not selected"}{!p.enabled && " — disabled by the organization admin, so requests are refused until you choose another default"}
          {isApprover && <>{" "}
            {p.enabled && !p.selected && <button onClick={() => void save(p, true, false)}>Select</button>}{" "}
            {p.enabled && !p.is_default && <button onClick={() => void save(p, true, true)}>Make default</button>}{" "}
            {p.selected && <button onClick={() => void save(p, false, false)}>Deselect</button>}
          </>}
        </li>)}</ul>
      )}
      {s.region}
    </Panel>
  );
}
