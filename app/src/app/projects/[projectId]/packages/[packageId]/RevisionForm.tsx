"use client";
// New revision as form fields (T-PILOT01-01, REQ-J03-05, AC-49): filled from a draft's latest version or from the predecessor's
// content; top-level fields the form does not show (adr_refs, open_inputs, attachments, capabilities …) stay in an advanced JSON view,
// and nested keys it does not show (spec_set, plan, each criterion and task) are kept as `rest` and merged back unchanged.
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { api, rid } from "@/ui/api";
import { Panel } from "@/ui/Shell";
import { refusal } from "@/ui/refusal";

type Rest = Record<string, unknown>;   // a predecessor's keys the form does not edit, written back as they were
type Criterion = { id: string; text: string; check: string; rest?: Rest };
type Task = { id: string; title: string; criteria: string; rest?: Rest };   // criteria covered, comma-separated in the form
export type RevisionFormState = { title: string; text: string; requirements: string; criteria: Criterion[]; plan: string; tasks: Task[]; nonGoals: string; policy: string; other: string;
  specRest?: Rest; planRest?: Rest };
export const EMPTY_FORM: RevisionFormState = { title: "", text: "", requirements: "", criteria: [], plan: "", tasks: [], nonGoals: "",
  policy: "CONST-SDD-001 v0.7", other: JSON.stringify({ adr_refs: [], open_inputs: [], attachments: [] }, null, 2) };

const FORM_KEYS = ["spec_set", "criteria", "plan", "tasks", "non_goals", "policy_version"];
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? v as Record<string, unknown> : {});
const str = (v: unknown) => (typeof v === "string" ? v : "");
const strs = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
const lines = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);
const without = (o: Rest, keys: string[]): Rest => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k)));
const num = (p: string, i: number) => `${p}-${String(i + 1).padStart(2, "0")}`;

/** A draft's fields (connector/runtime.ts DISCOVERY_FIELDS) onto the revision form; policy and other fields stay as they were. */
export function draftToForm(draft: Record<string, unknown>, from: RevisionFormState = EMPTY_FORM): RevisionFormState {
  const plan = strs(draft.plan_tasks);
  return { ...from, title: str(draft.title), text: str(draft.intent), requirements: strs(draft.requirements).join("\n"),
    criteria: strs(draft.acceptance_criteria).map((text, i) => ({ id: num("AC", i), text, check: "" })),
    plan: plan.join("\n"), tasks: plan.map((title, i) => ({ id: num("T", i), title, criteria: "" })), nonGoals: strs(draft.non_goals).join("\n") };
}

/** A predecessor's content onto the form. */
export function contentToForm(content: unknown): RevisionFormState {
  const c = obj(content); const spec = obj(c.spec_set); const plan = c.plan;
  const planText = typeof obj(plan).text === "string";
  return { title: str(spec.title), text: str(spec.text), requirements: strs(spec.requirements).join("\n"), specRest: without(spec, ["title", "text", "requirements"]),
    criteria: (Array.isArray(c.criteria) ? c.criteria : []).map((x) => { const o = obj(x); return { id: str(o.id), text: str(o.text), check: str(o.check), rest: without(o, ["id", "text", "check"]) }; }),
    plan: planText ? str(obj(plan).text) : plan == null ? "" : JSON.stringify(plan), planRest: planText ? without(obj(plan), ["text"]) : {},
    tasks: (Array.isArray(c.tasks) ? c.tasks : []).map((x) => { const o = obj(x); return { id: str(o.id), title: str(o.title), criteria: strs(o.criteria).join(", "), rest: without(o, ["id", "title", "criteria"]) }; }),
    nonGoals: strs(c.non_goals).join("\n"), policy: str(c.policy_version), other: JSON.stringify(without(c, FORM_KEYS), null, 2) };
}

/** The form back to revision content, with each kept `rest` under the form's fields; throws when the advanced JSON is not an object. */
export function formToContent(f: RevisionFormState): Record<string, unknown> {
  const other: unknown = f.other.trim() ? JSON.parse(f.other) : {};
  if (!other || typeof other !== "object" || Array.isArray(other)) throw new Error("Other fields must be a JSON object");
  const reqs = lines(f.requirements); const nonGoals = lines(f.nonGoals);
  return { ...other, spec_set: { ...f.specRest, title: f.title, text: f.text, ...(reqs.length ? { requirements: reqs } : {}) }, policy_version: f.policy,
    criteria: f.criteria.map(({ rest, ...c }) => ({ ...rest, ...c })), plan: { ...f.planRest, text: f.plan },
    tasks: f.tasks.map((t) => ({ ...t.rest, id: t.id, ...(t.title ? { title: t.title } : {}), criteria: t.criteria.split(",").map((x) => x.trim()).filter(Boolean) })),
    ...(nonGoals.length ? { non_goals: nonGoals } : {}) };
}

export function RevisionForm({ projectId, packageId, currentApproved, revisions, drafts, initial }: {
  projectId: string; packageId: string; currentApproved: string | null; revisions: Array<{ id: string; rev: number; status: string; content: unknown }>;
  drafts: Array<{ draft_id: string; title: string }>; initial?: RevisionFormState;
}) {
  const router = useRouter();
  const contentOf = (id: string) => revisions.find((r) => r.id === id)?.content;
  const [pred, setPred] = useState(currentApproved ?? "");
  const [form, setForm] = useState<RevisionFormState>(initial ?? (currentApproved ? contentToForm(contentOf(currentApproved)) : EMPTY_FORM));
  const [draft, setDraft] = useState(drafts[0]?.draft_id ?? ""); const [msg, setMsg] = useState<ReactNode>("");
  const set = (p: Partial<RevisionFormState>) => setForm((f) => ({ ...f, ...p }));
  const setRow = <K extends "criteria" | "tasks">(k: K, i: number, p: Partial<RevisionFormState[K][number]>) =>
    setForm((f) => ({ ...f, [k]: (f[k] as Array<RevisionFormState[K][number]>).map((x, j) => (j === i ? { ...x, ...p } : x)) }));
  function pickPredecessor(id: string) { setPred(id); setForm(id ? contentToForm(contentOf(id)) : EMPTY_FORM); }
  async function fillFromDraft() {
    const r = await api(`/api/v1/projects/${projectId}/drafts/${draft}`);
    if (!r.ok) { setMsg(refusal(r, "Not filled: ")); return; }
    setForm((f) => draftToForm({ title: r.data.title, ...obj(r.data.current?.content) }, f));
    setMsg("Filled from the draft's latest version; review it, then create the revision.");
  }
  async function create() {
    let content; try { content = formToContent(form); } catch (e) { setMsg((e as Error).message); return; }
    const r = await api(`/api/v1/packages/${packageId}/revisions`, { predecessorId: pred || null, content, requestId: rid() });
    setMsg(r.ok ? "Revision created (unapproved)." : refusal(r, "Not created: "));
    if (r.ok) { router.refresh(); router.push(`/projects/${projectId}/packages/${packageId}/revisions/${r.data.revision_id}`); }
  }
  const area = { style: { width: "100%" } };
  return (
    <Panel title="New revision (predecessor = the revision you are editing)">
      <p><label>Predecessor <select value={pred} onChange={(e) => pickPredecessor(e.target.value)}><option value="">none (first revision)</option>{revisions.map((r) => <option key={r.id} value={r.id}>#{r.rev} ({r.status})</option>)}</select></label></p>
      <p><label>Draft <select value={draft} onChange={(e) => setDraft(e.target.value)}>{drafts.length === 0 && <option value="">no drafts</option>}{drafts.map((d) => <option key={d.draft_id} value={d.draft_id}>{d.title}</option>)}</select></label>{" "}
        <button onClick={() => void fillFromDraft()} disabled={!draft}>Fill the form from draft</button></p>
      <fieldset><legend>Specification</legend>
        <p><label>Title <input value={form.title} onChange={(e) => set({ title: e.target.value })} /></label></p>
        <p><label>Text<br /><textarea value={form.text} onChange={(e) => set({ text: e.target.value })} rows={4} {...area} /></label></p>
        <p><label>Requirements (one per line)<br /><textarea value={form.requirements} onChange={(e) => set({ requirements: e.target.value })} rows={4} {...area} /></label></p>
      </fieldset>
      <fieldset><legend>Criteria</legend>
        <table><thead><tr><th>id</th><th>criterion</th><th>deciding check</th><th /></tr></thead><tbody>
          {form.criteria.map((c, i) => <tr key={i}>
            <td><input aria-label={`Criterion ${i + 1} id`} value={c.id} onChange={(e) => setRow("criteria", i, { id: e.target.value })} size={8} /></td>
            <td><input aria-label={`Criterion ${i + 1} text`} value={c.text} onChange={(e) => setRow("criteria", i, { text: e.target.value })} /></td>
            <td><input aria-label={`Criterion ${i + 1} deciding check`} value={c.check} onChange={(e) => setRow("criteria", i, { check: e.target.value })} /></td>
            <td><button onClick={() => set({ criteria: form.criteria.filter((_, j) => j !== i) })}>Remove</button></td></tr>)}
        </tbody></table>
        <button onClick={() => set({ criteria: [...form.criteria, { id: `AC-${String(form.criteria.length + 1).padStart(2, "0")}`, text: "", check: "" }] })}>Add criterion</button>
      </fieldset>
      <p><label>Plan<br /><textarea value={form.plan} onChange={(e) => set({ plan: e.target.value })} rows={4} {...area} /></label></p>
      <fieldset><legend>Tasks</legend>
        <table><thead><tr><th>id</th><th>title</th><th>criteria covered (comma-separated)</th><th /></tr></thead><tbody>
          {form.tasks.map((t, i) => <tr key={i}>
            <td><input aria-label={`Task ${i + 1} id`} value={t.id} onChange={(e) => setRow("tasks", i, { id: e.target.value })} size={8} /></td>
            <td><input aria-label={`Task ${i + 1} title`} value={t.title} onChange={(e) => setRow("tasks", i, { title: e.target.value })} /></td>
            <td><input aria-label={`Task ${i + 1} criteria covered`} value={t.criteria} onChange={(e) => setRow("tasks", i, { criteria: e.target.value })} /></td>
            <td><button onClick={() => set({ tasks: form.tasks.filter((_, j) => j !== i) })}>Remove</button></td></tr>)}
        </tbody></table>
        <button onClick={() => set({ tasks: [...form.tasks, { id: `T-${String(form.tasks.length + 1).padStart(2, "0")}`, title: "", criteria: "" }] })}>Add task</button>
      </fieldset>
      <p><label>Non-goals (one per line)<br /><textarea value={form.nonGoals} onChange={(e) => set({ nonGoals: e.target.value })} rows={3} {...area} /></label></p>
      <p><label>Policy version <input value={form.policy} onChange={(e) => set({ policy: e.target.value })} /></label></p>
      <details><summary>Other fields (advanced)</summary>
        <label>Other fields as JSON (ADR references, open inputs, attachments, capabilities)<br /><textarea value={form.other} onChange={(e) => set({ other: e.target.value })} rows={6} style={{ width: "100%", fontFamily: "monospace" }} /></label>
      </details>
      <p><button onClick={() => void create()}>Create revision</button></p>
      {msg && <div role="status">{msg}</div>}
    </Panel>
  );
}
