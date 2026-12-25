"use client";
// New revision as form fields (T-PILOT01-01, REQ-J03-05, AC-49): filled from a draft's latest version or from the predecessor's
// content; top-level fields the form does not show (adr_refs, open_inputs, attachments, capabilities …) stay in an advanced JSON view,
// and nested keys it does not show (spec_set, plan, each criterion and task) are kept as `rest` and merged back unchanged.
// A plan stored as a string is edited and written back as a string; any other plan without a string `text` is edited as JSON.
// List entries the form cannot show (not strings) are kept: an unedited list is written back as it was, an edited one gets them
// after its edited strings; a list stored as anything but an array is written back as it was while its field stays empty.
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api } from "@/ui/api";
import { useAction } from "@/ui/announce";
import { Panel } from "@/ui/Panel";
import { ENDED_TEXT_KEPT, refusal } from "@/ui/refusal";
import { revisionStatusText } from "@/ui/revisionStatus";
import { readAnswer, selectedDraft } from "@/ui/outcomes";
import { PRIMARY } from "@/ui/primary";

type Rest = Record<string, unknown>;   // a predecessor's keys the form does not edit, written back as they were
type Criterion = { id: string; text: string; check: string; rest?: Rest };
type Task = { id: string; title: string; criteria: string; rest?: Rest };   // criteria covered, comma-separated in the form
export type RevisionFormState = { title: string; text: string; requirements: string; criteria: Criterion[]; plan: string; tasks: Task[]; nonGoals: string; policy: string; other: string;
  specRest?: Rest; planRest?: Rest; planAs?: "string" | "json" };
// The policy version starts empty and is required: the author names it, the form gives no default (Stephen's decision Q8, lows triage
// 2026-12-17; drill D6b, ux01-walk-lows).
export const EMPTY_FORM: RevisionFormState = { title: "", text: "", requirements: "", criteria: [], plan: "", tasks: [], nonGoals: "",
  policy: "", other: JSON.stringify({ adr_refs: [], open_inputs: [], attachments: [] }, null, 2) };

const FORM_KEYS = ["spec_set", "criteria", "plan", "tasks", "non_goals", "policy_version"];
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? v as Record<string, unknown> : {});
const str = (v: unknown) => (typeof v === "string" ? v : "");
const strs = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
const lines = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);
const without = (o: Rest, keys: string[]): Rest => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k)));
/** A list the form edits as strings, back with the entries it could not show (see the header). */
const keep = (orig: unknown, edited: string[]): unknown => {
  if (!Array.isArray(orig)) return edited.length || orig === undefined ? edited : orig;   // a non-list left empty stays as stored
  const s = strs(orig);
  return s.length === edited.length && s.every((x, i) => x === edited[i]) ? orig : [...edited, ...orig.filter((x) => typeof x !== "string")];
};
/** The refusal of a revision with no policy version: the code UNPROCESSABLE and the message of the readiness check ("policy version missing"). */
export const POLICY_MISSING = { ok: false, status: 422, data: { error: "UNPROCESSABLE", message: "policy version missing; name the policy version" } } as const;
/** The refusal the form gives before it sends, or null when the form may be sent: a policy version that is empty or only spaces. */
export const formRefusal = (f: Pick<RevisionFormState, "policy">) => (f.policy.trim() ? null : POLICY_MISSING);
const num = (p: string, i: number) => `${p}-${String(i + 1).padStart(2, "0")}`;

/** A draft's fields (connector/runtime.ts DISCOVERY_FIELDS) onto the revision form; policy and other fields stay as they were. */
export function draftToForm(draft: Record<string, unknown>, from: RevisionFormState = EMPTY_FORM): RevisionFormState {
  const plan = strs(draft.plan_tasks);
  return { ...from, specRest: without(from.specRest ?? {}, ["requirements"]), planAs: undefined, title: str(draft.title), text: str(draft.intent), requirements: strs(draft.requirements).join("\n"),
    criteria: strs(draft.acceptance_criteria).map((text, i) => ({ id: num("AC", i), text, check: "" })),
    plan: plan.join("\n"), tasks: plan.map((title, i) => ({ id: num("T", i), title, criteria: "" })), nonGoals: strs(draft.non_goals).join("\n") };
}

/** A predecessor's content onto the form. */
export function contentToForm(content: unknown): RevisionFormState {
  const c = obj(content); const spec = obj(c.spec_set); const plan = c.plan;
  const planText = typeof obj(plan).text === "string";
  const planAs = typeof plan === "string" ? "string" : plan == null || planText ? undefined : "json";
  return { title: str(spec.title), text: str(spec.text), requirements: strs(spec.requirements).join("\n"), specRest: without(spec, ["title", "text"]),
    criteria: (Array.isArray(c.criteria) ? c.criteria : []).map((x) => { const o = obj(x); return { id: str(o.id), text: str(o.text), check: str(o.check), rest: without(o, ["id", "text", "check"]) }; }),
    plan: typeof plan === "string" ? plan : planText ? str(obj(plan).text) : plan == null ? "" : JSON.stringify(plan, null, 2), planRest: planText ? without(obj(plan), ["text"]) : {}, planAs,
    tasks: (Array.isArray(c.tasks) ? c.tasks : []).map((x) => { const o = obj(x); return { id: str(o.id), title: str(o.title), criteria: strs(o.criteria).join(", "), rest: without(o, ["id", "title"]) }; }),
    nonGoals: strs(c.non_goals).join("\n"), policy: str(c.policy_version), other: JSON.stringify(without(c, FORM_KEYS), null, 2) };
}

/** The form back to revision content, with each kept `rest` under the form's fields; throws when the advanced JSON is not an object. */
export function formToContent(f: RevisionFormState): Record<string, unknown> {
  const other: unknown = f.other.trim() ? JSON.parse(f.other) : {};
  if (!other || typeof other !== "object" || Array.isArray(other)) throw new Error("Other fields must be a JSON object");
  let plan: unknown = f.planAs === "string" ? f.plan : { ...f.planRest, text: f.plan };
  if (f.planAs === "json") try { plan = JSON.parse(f.plan); } catch { throw new Error("The plan must stay JSON, as the predecessor stored it"); }
  const reqs = keep(f.specRest?.requirements, lines(f.requirements)); const nonGoals = lines(f.nonGoals);
  return { ...other, spec_set: { ...without(f.specRest ?? {}, ["requirements"]), title: f.title, text: f.text, ...(lines(f.requirements).length || (f.specRest && "requirements" in f.specRest) ? { requirements: reqs } : {}) }, policy_version: f.policy,
    criteria: f.criteria.map(({ rest, ...c }) => ({ ...rest, ...c })), plan,
    tasks: f.tasks.map((t) => ({ ...t.rest, id: t.id, ...(t.title ? { title: t.title } : {}), criteria: keep(t.rest?.criteria, t.criteria.split(",").map((x) => x.trim()).filter(Boolean)) })),
    ...(nonGoals.length ? { non_goals: nonGoals } : {}) };
}

/** The address without the arrival's fromDraft parameter (ux01-05 review: a reload filled the form again over the edits). */
export function withoutFromDraft(href: string): string {
  const u = new URL(href); u.searchParams.delete("fromDraft");
  return u.pathname + u.search + u.hash;
}

export function RevisionForm({ projectId, packageId, currentApproved, revisions, drafts, initial, fillFrom = null, primary = false }: {
  projectId: string; packageId: string; currentApproved: string | null; revisions: Array<{ id: string; rev: number; status: string; content: unknown }>;
  drafts: Array<{ draft_id: string; title: string }>; initial?: RevisionFormState;
  /** creating the revision is the screen's one primary act (arrival with ?revise=1) */ primary?: boolean;
  /** A draft to fill the form from once, on arrival from "Make a package from this draft" (T-UX01-05, REQ-J03-05): the existing fill. */
  fillFrom?: string | null;
}) {
  const router = useRouter();
  const contentOf = (id: string) => revisions.find((r) => r.id === id)?.content;
  const [pred, setPred] = useState(currentApproved ?? "");
  const [form, setForm] = useState<RevisionFormState>(initial ?? (currentApproved ? contentToForm(contentOf(currentApproved)) : EMPTY_FORM));
  const [picked, setDraft] = useState(fillFrom && drafts.some((d) => d.draft_id === fillFrom) ? fillFrom : drafts[0]?.draft_id ?? ""); const draft = selectedDraft(picked, drafts.map((d) => ({ id: d.draft_id })));
  const { guard, send, leave, busy, region, s } = useAction();   // busy while in flight (REC-AUDIT-005 db-delivery-2#5)
  const set = (p: Partial<RevisionFormState>) => setForm((f) => ({ ...f, ...p }));
  const setRow = <K extends "criteria" | "tasks">(k: K, i: number, p: Partial<RevisionFormState[K][number]>) =>
    setForm((f) => ({ ...f, [k]: (f[k] as Array<RevisionFormState[K][number]>).map((x, j) => (j === i ? { ...x, ...p } : x)) }));
  function pickPredecessor(id: string) { setPred(id); setForm(id ? contentToForm(contentOf(id)) : EMPTY_FORM); }
  const fillFromDraft = () => guard(async () => {
    s.begin();
    const r = readAnswer(await api(`/api/v1/projects/${projectId}/drafts/${draft}`));
    if (!r.ok) { s.fail(refusal(r, "Not filled: ", "", { ended: ENDED_TEXT_KEPT })); return; }
    setForm((f) => draftToForm({ title: r.data.title, ...obj(r.data.current?.content) }, f));
    // the address loses fromDraft, so a reload keeps the person's edits and does not fill again (ux01-05 review); the history API
    // changes only the address, never the page's props, so the open form stays open
    window.history.replaceState(window.history.state, "", withoutFromDraft(window.location.href));
    s.say("Filled from the draft's latest version; review it, then create the revision.");
  });
  // arriving from the draft's screen: fill once from that draft, as the "Fill the form from draft" button does
  const filled = useRef(false);
  useEffect(() => { if (fillFrom && !filled.current && draft === fillFrom) { filled.current = true; void fillFromDraft(); } });   // once, on arrival (the ref guards a second run)
  const create = () => guard(async () => {
    s.begin();
    // a required field, refused before the request with the code and the words of the readiness check (DEC-248 clause 4)
    const refused = formRefusal(form); if (refused) { s.fail(refusal(refused, "Not created: ")); return; }
    let content; try { content = formToContent(form); } catch (e) { s.fail((e as Error).message); return; }
    const r = await send({ url: `/api/v1/packages/${packageId}/revisions`, key: "revision-create", body: { predecessorId: pred || null, content } });
    if (!r.ok) { s.fail(refusal(r, "Not created: ", "", { ended: ENDED_TEXT_KEPT })); return; }
    // a navigation to the new revision, not a refresh of this page: the new page starts at its top (T-QUAL01-06)
    // busy stays on until the new page opens, so a second click cannot create a second revision (REC-AUDIT-006 UI-4)
    s.say("Revision created (unapproved)."); leave(); router.refresh(); router.push(`/projects/${projectId}/packages/${packageId}/revisions/${r.data.revision_id}`);
  });
  const area = { className: "app-w-full" };
  return (
    <Panel title="New revision" id="new-revision">
      <p>The predecessor is the revision you are editing; the new one is fixed once created.</p>
      <p><label>Predecessor <select value={pred} onChange={(e) => pickPredecessor(e.target.value)}><option value="">none (first revision)</option>{revisions.map((r) => <option key={r.id} value={r.id}>#{r.rev} ({revisionStatusText(r.status)})</option>)}</select></label></p>
      <p><label>Draft <select value={draft} onChange={(e) => setDraft(e.target.value)}>{drafts.length === 0 && <option value="">no drafts</option>}{drafts.map((d) => <option key={d.draft_id} value={d.draft_id}>{d.title}</option>)}</select></label>{" "}
        <button onClick={() => void fillFromDraft()} disabled={busy || !draft}>Fill the form from draft</button></p>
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
            <td><button aria-label={`Remove criterion ${i + 1}`} onClick={() => set({ criteria: form.criteria.filter((_, j) => j !== i) })}>Remove</button></td></tr>)}
        </tbody></table>
        <button onClick={() => set({ criteria: [...form.criteria, { id: `AC-${String(form.criteria.length + 1).padStart(2, "0")}`, text: "", check: "" }] })}>Add criterion</button>
      </fieldset>
      <p><label>Plan{form.planAs === "json" ? " (JSON, as the predecessor stored it)" : ""}<br /><textarea value={form.plan} onChange={(e) => set({ plan: e.target.value })} rows={4} {...area} /></label></p>
      <fieldset><legend>Tasks</legend>
        <table><thead><tr><th>id</th><th>title</th><th>criteria covered (comma-separated)</th><th /></tr></thead><tbody>
          {form.tasks.map((t, i) => <tr key={i}>
            <td><input aria-label={`Task ${i + 1} id`} value={t.id} onChange={(e) => setRow("tasks", i, { id: e.target.value })} size={8} /></td>
            <td><input aria-label={`Task ${i + 1} title`} value={t.title} onChange={(e) => setRow("tasks", i, { title: e.target.value })} /></td>
            <td><input aria-label={`Task ${i + 1} criteria covered`} value={t.criteria} onChange={(e) => setRow("tasks", i, { criteria: e.target.value })} /></td>
            <td><button aria-label={`Remove task ${i + 1}`} onClick={() => set({ tasks: form.tasks.filter((_, j) => j !== i) })}>Remove</button></td></tr>)}
        </tbody></table>
        <button onClick={() => set({ tasks: [...form.tasks, { id: `T-${String(form.tasks.length + 1).padStart(2, "0")}`, title: "", criteria: "" }] })}>Add task</button>
      </fieldset>
      <p><label>Non-goals (one per line)<br /><textarea value={form.nonGoals} onChange={(e) => set({ nonGoals: e.target.value })} rows={3} {...area} /></label></p>
      <p><label>Policy version (required) <input required value={form.policy} onChange={(e) => set({ policy: e.target.value })} /></label></p>
      <details><summary>Other fields (advanced)</summary>
        <label>Other fields as JSON (ADR references, open inputs, attachments, capabilities)<br /><textarea value={form.other} onChange={(e) => set({ other: e.target.value })} rows={6} className="app-w-full app-mono" /></label>
      </details>
      <p><button disabled={busy} {...(primary ? PRIMARY : {})} onClick={() => void create()}>Create revision</button></p>
      {region}
    </Panel>
  );
}
