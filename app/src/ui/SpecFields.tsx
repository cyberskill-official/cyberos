// A revision's specification on its screen (REQ-J03-05).
/** The specification as labelled fields (title, text, requirements), not raw JSON (p3-cosmetic, gate 2 review 2026-11-02 note 1);
 *  other keys stay in a folded JSON view. A specification that is not an object is shown as JSON. */
export function SpecFields({ spec }: { spec: unknown }) {
  if (!spec || typeof spec !== "object" || Array.isArray(spec)) return <pre>{JSON.stringify(spec ?? null, null, 2)}</pre>;
  const { title, text, requirements, ...rest } = spec as Record<string, unknown>;
  const reqs = Array.isArray(requirements) ? requirements : requirements == null ? [] : [requirements];
  const shown = (v: unknown) => (typeof v === "string" ? v : JSON.stringify(v));
  return <dl>
    <dt>Title</dt><dd>{typeof title === "string" && title ? title : <em>none</em>}</dd>
    <dt>Text</dt><dd>{typeof text === "string" && text ? text.split("\n").map((l, i) => <span key={i}>{i > 0 && <br />}{l}</span>) : <em>none</em>}</dd>
    <dt>Requirements</dt><dd>{reqs.length ? <ul>{reqs.map((r, i) => <li key={i}>{shown(r)}</li>)}</ul> : <em>none</em>}</dd>
    {Object.keys(rest).length > 0 && <><dt>Other fields</dt><dd><details><summary>As JSON</summary><pre>{JSON.stringify(rest, null, 2)}</pre></details></dd></>}
  </dl>;
}
