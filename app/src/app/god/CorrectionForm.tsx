"use client";
// The organization owner's correction of one entry of the override record (spec REQ-GOD-06; revision v0.26.8, T-GOD02-09; the
// screens say "override record" for the GOD record, AC-55). A correction is a new entry that cites this one and carries only the
// fields filled in here, with the reason; the entry itself does not change. A field left empty is not corrected: a correction
// cannot clear a field, so the reason says a cleared value. The server checks each field; the result is announced and the page
// read again, through the shared action hook (busy until settled, one request id per intent).
import { useState } from "react";
import { useAction } from "@/ui/announce";
import { ENDED_TEXT_KEPT } from "@/ui/refusal";
import { GOD_CORRECTION_FIELDS, type GodCorrectionField } from "@/domain/god";

/** Each field's label, in plain words; the values themselves are identifiers, codes and fingerprints. */
const FIELD_LABEL: Record<GodCorrectionField, string> = {
  holder_id: "Holder (id)",
  holder_kind: "Holder's kind (person or service)",
  granter_id: "Granter (id)",
  operation: "Operation",
  rule_codes: "Rule codes (separated by commas)",
  subject_kind: "Subject's kind",
  subject_id: "Subject (id)",
  subject_sha256: "Subject's fingerprint",
  before_sha256: "Fingerprint of what was there before",
};

/** The fields filled in, as the route takes them: the rule codes as a list, every other field as its text. */
export function correctionBody(values: Partial<Record<GodCorrectionField, string>>): Partial<Record<GodCorrectionField, string | string[]>> {
  const out: Partial<Record<GodCorrectionField, string | string[]>> = {};
  for (const f of GOD_CORRECTION_FIELDS) {
    const v = (values[f] ?? "").trim();
    if (!v) continue;
    out[f] = f === "rule_codes" ? v.split(",").map((c) => c.trim()).filter(Boolean) : v;
  }
  return out;
}

export function CorrectionForm({ seq }: { seq: number }) {
  const { run, region, busy } = useAction({ lead: "Not done: ", ended: ENDED_TEXT_KEPT });
  const [reason, setReason] = useState(""); const [values, setValues] = useState<Partial<Record<GodCorrectionField, string>>>({});
  return (
    <details data-correction-form={seq}>
      <summary>Correct this entry</summary>
      <p>The correction is a new entry that cites entry {seq}; this entry does not change. Fill in only the fields you correct. A field
        is never cleared: if a value should be empty, say so in the reason.</p>
      <p><label>Reason <textarea value={reason} maxLength={20000} onChange={(e) => setReason(e.target.value)} /></label></p>
      <ul>{GOD_CORRECTION_FIELDS.map((f) => <li key={f}><label>{FIELD_LABEL[f]} <input value={values[f] ?? ""} autoComplete="off"
        onChange={(e) => setValues((v) => ({ ...v, [f]: e.target.value }))} /></label></li>)}</ul>
      <button disabled={busy || !reason.trim()} onClick={() => void run({ url: "/api/v1/god/record/corrections", key: "correction", body: { seq, reason, fields: correctionBody(values) } },
        `The correction of entry ${seq} is recorded as a new entry.`, { onOk: () => { setReason(""); setValues({}); } })}>Record the correction</button>
      {region}
    </details>
  );
}
