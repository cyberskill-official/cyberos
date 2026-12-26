"use client";
import { useState } from "react";
import { useAction } from "@/ui/announce";
import { ENDED_TEXT_KEPT } from "@/ui/refusal";
import type { ReviewerRefusal, UncountedProofReason } from "@/domain/team";
import type { ProofContractRefusal } from "@/domain/source";
import { PRIMARY } from "@/ui/primary";
import { placedRun } from "@/ui/outcomes";
/** A run this version names (delivery_view named_runs): its proof that counts at Gate 2, and whether the signed-in member is offered
 *  the proof control. proof_offered decides that: the person whom the package's case names, while the run has no proof that counts
 *  and its generation contract is approved for the revision (REQ-TEAM-04, REQ-J05-08). */
export type NamedRun = { id: string; kind: string; output_commit: string | null; recorded_by: string;
  proof: { verdict: string; assessor: string; at: string } | null; can_prove: boolean;
  /** 0266: why no proof of this run counts at Gate 2, whoever records it, or null */
  contract_refusal: ProofContractRefusal | null;
  /** 0268 (revision v0.47): full separation, why the present evidence reviewer cannot record the proof that this version awaits */
  reviewer_refusal: ReviewerRefusal | null;
  /** 0133 (review R2-M-1): full separation, the evidence reviewer's newest proof, recorded but not counted at Gate 2, and why */
  uncounted_proof: { verdict: string; assessor: string; at: string; reason: UncountedProofReason | null } | null };

/** The request the control sends: the existing proof route of that run (REQ-J05-08; who may record is record_proof's rule). */
export const proofCall = (runId: string, verdict: string, notes: string, units: string[]) =>
  ({ url: `/api/v1/run-manifests/${runId}/proofs`, key: `proof:${runId}`, body: { verdict, notes: notes.trim() || null, units } });

// Regeneration proof on the delivery page (REQ-J05-08, AC-61; T-STATE01-05): verdict, notes and the generated coverage units the
// proof covers, beside one run the version names.
export function ProofActions({ run, place, generatedUnits, primary = false }: { run: NamedRun; place: number | null; generatedUnits: string[]; primary?: boolean }) {
  const [verdict, setVerdict] = useState("pass"); const [notes, setNotes] = useState(""); const [units, setUnits] = useState<string[]>([]);
  const { run: send, busy, region } = useAction({ lead: "Not recorded: ", ended: ENDED_TEXT_KEPT });
  // the run by its place in the list and its name, never its identifier (REQ-UI-05 (4); review M-4 of N2)
  const short = placedRun(run, place);
  // busy while in flight (a double click stored two proofs), and one request id for each intent (useAction)
  const record = () => send(proofCall(run.id, verdict, notes, units), `Proof recorded for ${short}: ${verdict}.`, { onOk: () => { setNotes(""); setUnits([]); } });
  return (
    <div>
      <select aria-label={`Proof verdict for ${short}`} value={verdict} onChange={(e) => setVerdict(e.target.value)}><option value="pass">pass</option><option value="fail">fail</option></select>{" "}
      <input aria-label={`Proof notes for ${short}`} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="notes" className="app-w-md" />{" "}
      {generatedUnits.length > 0 && <select multiple aria-label={`Generated units the proof of ${short} covers`} value={units}
        onChange={(e) => setUnits(Array.from(e.target.selectedOptions, (o) => o.value))}>{generatedUnits.map((u) => <option key={u} value={u}>{u}</option>)}</select>}{" "}
      <button aria-label={`Record proof for ${short}`} {...(primary ? PRIMARY : {})} disabled={busy} onClick={() => void record()}>Record proof</button>
      {region}
    </div>
  );
}
