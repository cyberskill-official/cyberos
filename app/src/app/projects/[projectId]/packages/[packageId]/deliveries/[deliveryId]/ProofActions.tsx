"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, rid } from "@/ui/api";
import { useActionStatus } from "@/ui/announce";
import { refusal } from "@/ui/refusal";
/** A run this version names (delivery_view named_runs, 0107): its proof by the evidence reviewer of that time, and whether the
 *  signed-in member is offered the proof control (the current evidence reviewer, not the run's creator, while there is no such proof). */
export type NamedRun = { id: string; kind: string; output_commit: string | null; recorded_by: string;
  proof: { verdict: string; assessor: string; at: string } | null; can_prove: boolean };

/** The request the control sends: the existing proof route of that run (REQ-J05-08; who may record is record_proof's rule). */
export const proofCall = (runId: string, verdict: string, notes: string, units: string[]) =>
  ({ url: `/api/v1/run-manifests/${runId}/proofs`, body: { verdict, notes: notes.trim() || null, units } });

// Regeneration proof on the delivery page (REQ-J05-08, AC-61; T-STATE01-05): verdict, notes and the generated coverage units the
// proof covers, beside one run the version names.
export function ProofActions({ run, generatedUnits }: { run: NamedRun; generatedUnits: string[] }) {
  const router = useRouter(); const s = useActionStatus(router);
  const [verdict, setVerdict] = useState("pass"); const [notes, setNotes] = useState(""); const [units, setUnits] = useState<string[]>([]);
  const short = run.id.slice(0, 8);
  const record = async () => {
    s.begin(); const c = proofCall(run.id, verdict, notes, units);
    const r = await api(c.url, { ...c.body, requestId: rid() });
    if (r.ok) { setNotes(""); setUnits([]); s.say(`Proof recorded for run ${short}: ${verdict}.`, { refresh: true }); } else s.fail(refusal(r, "Not recorded: "));
  };
  return (
    <div>
      <select aria-label={`Proof verdict for run ${short}`} value={verdict} onChange={(e) => setVerdict(e.target.value)}><option value="pass">pass</option><option value="fail">fail</option></select>{" "}
      <input aria-label={`Proof notes for run ${short}`} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="notes" className="app-w-md" />{" "}
      {generatedUnits.length > 0 && <select multiple aria-label={`Generated units the proof of run ${short} covers`} value={units}
        onChange={(e) => setUnits(Array.from(e.target.selectedOptions, (o) => o.value))}>{generatedUnits.map((u) => <option key={u} value={u}>{u}</option>)}</select>}{" "}
      <button onClick={() => void record()}>Record proof</button>
      {s.region}
    </div>
  );
}
