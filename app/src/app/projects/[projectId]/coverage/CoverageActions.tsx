"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, rid } from "@/ui/api";
import { Panel } from "@/ui/Shell";
export function CoverageActions({ projectId }: { projectId: string }) {
  const router = useRouter(); const [unit, setUnit] = useState(""); const [cls, setCls] = useState("transitional"); const [why, setWhy] = useState(""); const [elig, setElig] = useState("eligible"); const [msg, setMsg] = useState("");
  return (
    <Panel title="Record or update a unit (new version; history kept)">
      <p><input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="path or component" style={{ width: "40%" }} />{" "}
        <select value={cls} onChange={(e) => setCls(e.target.value)}>{["governing-input", "generated", "transitional", "external-dependency", "excluded"].map((c) => <option key={c}>{c}</option>)}</select>{" "}
        <select value={elig} onChange={(e) => setElig(e.target.value)}>{["eligible", "ineligible", "retired", "unavailable"].map((c) => <option key={c}>{c}</option>)}</select></p>
      <p><input value={why} onChange={(e) => setWhy(e.target.value)} placeholder="rationale" style={{ width: "70%" }} />{" "}
        <button disabled={!unit.trim() || !why.trim()} onClick={async () => { const r = await api(`/api/v1/projects/${projectId}/coverage`, { unit, classification: cls, rationale: why, eligibility: elig, requestId: rid() }); setMsg(r.ok ? "Recorded." : `Refused (${r.status}): ${r.data?.error} ${r.data?.message ?? ""}`); if (r.ok) { setUnit(""); setWhy(""); router.refresh(); } }}>Record</button> {msg}</p>
    </Panel>
  );
}
