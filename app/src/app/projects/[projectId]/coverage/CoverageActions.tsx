"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, rid } from "@/ui/api";
import { useActionStatus } from "@/ui/announce";
import { Panel } from "@/ui/Shell";
import { refusal } from "@/ui/refusal";
export function CoverageActions({ projectId }: { projectId: string }) {
  const router = useRouter(); const [unit, setUnit] = useState(""); const [cls, setCls] = useState("transitional"); const [why, setWhy] = useState(""); const [elig, setElig] = useState("eligible"); const s = useActionStatus(router);
  return (
    <Panel title="Record or update a unit (new version; history kept)">
      <p><input aria-label="Unit (path or component)" value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="path or component" style={{ width: "40%" }} />{" "}
        <select aria-label="Classification" value={cls} onChange={(e) => setCls(e.target.value)}>{["governing-input", "generated", "transitional", "external-dependency", "excluded"].map((c) => <option key={c}>{c}</option>)}</select>{" "}
        <select aria-label="Eligibility" value={elig} onChange={(e) => setElig(e.target.value)}>{["eligible", "ineligible", "retired", "unavailable"].map((c) => <option key={c}>{c}</option>)}</select></p>
      <div><input aria-label="Rationale" value={why} onChange={(e) => setWhy(e.target.value)} placeholder="rationale" style={{ width: "70%" }} />{" "}
        <button disabled={!unit.trim() || !why.trim()} onClick={async () => { s.begin(); const r = await api(`/api/v1/projects/${projectId}/coverage`, { unit, classification: cls, rationale: why, eligibility: elig, requestId: rid() }); if (r.ok) { setUnit(""); setWhy(""); s.say("Recorded.", { refresh: true }); } else s.fail(refusal(r, "Not recorded: ")); }}>Record</button></div>
      {s.region}
    </Panel>
  );
}
