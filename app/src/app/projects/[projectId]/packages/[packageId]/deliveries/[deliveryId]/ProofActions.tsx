"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useActionStatus, useIntentSend } from "@/ui/announce";

import { ENDED_TEXT_KEPT, refusal } from "@/ui/refusal";
import type { UncountedProofReason } from "@/domain/team";
import { PRIMARY } from "@/ui/primary";
import { placedRun } from "@/ui/outcomes";
/** A run this version names (delivery_view named_runs, 0107): its proof by the evidence reviewer of that time, and whether the
 *  signed-in member is offered the proof control (the current evidence reviewer, not the run's creator, while there is no such proof). */
export type NamedRun = { id: string; kind: string; output_commit: string | null; recorded_by: string;
  proof: { verdict: string; assessor: string; at: string } | null; can_prove: boolean;
  /** 0133 (review R2-M-1): full separation, the evidence reviewer's newest proof, recorded but not counted at Gate 2, and why */
  uncounted_proof: { verdict: string; assessor: string; at: string; reason: UncountedProofReason | null } | null };

/** The request the control sends: the existing proof route of that run (REQ-J05-08; who may record is record_proof's rule). */
export const proofCall = (runId: string, verdict: string, notes: string, units: string[]) =>
  ({ url: `/api/v1/run-manifests/${runId}/proofs`, key: `proof:${runId}`, body: { verdict, notes: notes.trim() || null, units } });

// Regeneration proof on the delivery page (REQ-J05-08, AC-61; T-STATE01-05): verdict, notes and the generated coverage units the
// proof covers, beside one run the version names.
export function ProofActions({ run, place, generatedUnits, primary = false }: { run: NamedRun; place: number | null; generatedUnits: string[]; primary?: boolean }) {
  const router = useRouter(); const s = useActionStatus(router);
  const [verdict, setVerdict] = useState("pass"); const [notes, setNotes] = useState(""); const [units, setUnits] = useState<string[]>([]);
  const [busy, setBusy] = useState(false); const sendIntent = useIntentSend();
  // the run by its place in the list and its name, never its identifier (REQ-UI-05 (4); review M-4 of N2)
  const short = placedRun(run, place);
  // busy while in flight (a double click stored two proofs) and one request id per intent, reused when the same proof is retried
  const record = async () => {
    s.begin(); setBusy(true);
    try {
      const c = proofCall(run.id, verdict, notes, units);
      const r = await sendIntent(c);
      if (r.ok) { setNotes(""); setUnits([]); s.say(`Proof recorded for ${short}: ${verdict}.`, { refresh: true }); } else s.fail(refusal(r, "Not recorded: ", "", { ended: ENDED_TEXT_KEPT }));
    } finally { setBusy(false); }
  };
  return (
    <div>
      <select aria-label={`Proof verdict for ${short}`} value={verdict} onChange={(e) => setVerdict(e.target.value)}><option value="pass">pass</option><option value="fail">fail</option></select>{" "}
      <input aria-label={`Proof notes for ${short}`} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="notes" className="app-w-md" />{" "}
      {generatedUnits.length > 0 && <select multiple aria-label={`Generated units the proof of ${short} covers`} value={units}
        onChange={(e) => setUnits(Array.from(e.target.selectedOptions, (o) => o.value))}>{generatedUnits.map((u) => <option key={u} value={u}>{u}</option>)}</select>}{" "}
      <button aria-label={`Record proof for ${short}`} {...(primary ? PRIMARY : {})} disabled={busy || s.refreshing} onClick={() => void record()}>Record proof</button>
      {s.region}
    </div>
  );
}
