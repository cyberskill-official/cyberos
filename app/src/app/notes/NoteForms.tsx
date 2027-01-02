"use client";
// The forms and the list of the module-improvement notes (T-NOTE01-01; spec REQ-NOTE-01 to REQ-NOTE-04, AC-NOTE-01; DEC-248 clauses 4
// and 5). The server gives the state of a note and makes the preview: this file does not compute them. A send needs the preview of
// the same notes, with no flag. No control sets a flag aside. After a send, the person opens the prefilled issue in his own browser,
// or saves the export file: this page makes no request to the origin.
// Each action uses the shared action hook: busy until settled, one request id for each intent, and the result read back from the
// server's answer and announced.
import { OWNER_ACCESS_ENDED_WAITS } from "@/ui/ownerAccessEnded";
import Link from "next/link";
import { useState } from "react";
import { useAction } from "@/ui/announce";
import { api, type ApiResult } from "@/ui/api";
import { when } from "@/ui/ItemList";
import { readAnswer } from "@/ui/outcomes";
import { exportWords, flaggedWords, NOTE_LIMITS, VERSION_UNKNOWN, type Note, type NoteFlag, type NotePreview, type NoteSend, type NoteState, type NotesView } from "@/domain/noteText";

type ModuleName = { id: string; name: string };

/** Each state, in plain words, keyed by the declaration, so a state with no words fails the type check. */
export const NOTE_STATE_WORDS = { written: "Not sent", sent: "Sent" } as const satisfies Record<NoteState, string>;

export type NoteFields = { module: string; moduleVersion: string; place: string; problem: string; proposal: string; evidence: string };
const EMPTY = { place: "", problem: "", proposal: "", evidence: "" };
export const fieldsOf = (n: Note): NoteFields => ({ module: n.module, moduleVersion: n.module_version, place: n.place, problem: n.problem, proposal: n.proposal, evidence: n.evidence });
/** True when each field has text, so the server can accept the note. */
export const isComplete = (f: NoteFields): boolean => Object.values(f).every((v) => v.trim() !== "");

function Fields({ f, set, modules }: { f: NoteFields; set: (f: NoteFields) => void; modules: ModuleName[] }) {
  const area = (k: "problem" | "proposal" | "evidence", label: string) => (
    <p><label>{label}<br /><textarea value={f[k]} rows={4} maxLength={NOTE_LIMITS.text} onChange={(e) => set({ ...f, [k]: e.target.value })} /></label></p>);
  return (
    <>
      <p><label>Module <select value={f.module} onChange={(e) => set({ ...f, module: e.target.value })}>
          {modules.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>{" "}
        <label>Module version <input value={f.moduleVersion} maxLength={NOTE_LIMITS.version} onChange={(e) => set({ ...f, moduleVersion: e.target.value })} /></label></p>
      <p><label>Place found (a screen, a file or a command) <input value={f.place} maxLength={NOTE_LIMITS.place} onChange={(e) => set({ ...f, place: e.target.value })} /></label></p>
      {area("problem", "What went wrong")}
      {area("proposal", "The proposed change")}
      {area("evidence", "The evidence (no project content and no secret)")}
    </>
  );
}

/** Writes a note, in a project of the person or outside a project. */
export function NoteForm({ projects, modules, readsOutside, version }: { projects: NotesView["projects"]; modules: ModuleName[]; readsOutside: boolean; version: string | null }) {
  const { run, region, busy } = useAction({ lead: "Not written: " });
  const [projectId, setProjectId] = useState(projects[0]?.id ?? "");
  const [f, setF] = useState<NoteFields>({ module: modules[0]?.id ?? "", moduleVersion: version ?? VERSION_UNKNOWN, ...EMPTY });
  return (
    <div>
      <p><label>Project <select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
        {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        <option value="">No project</option></select></label></p>
      <p data-note-readers>{projectId !== "" ? "The current members of this project read the note."
        : readsOutside ? "Only the organization owner reads a note with no project." : "Only the organization owner reads a note with no project. You do not see it on this page after you write it."}</p>
      <Fields f={f} set={setF} modules={modules} />
      <p data-note-version>{version !== null ? `The modules of this installation have the version ${version}. Change the version only when the note is about another one.`
        : `This installation does not know the version of its modules. The operator can read it in the installation report. If nobody can tell you, keep the word "${VERSION_UNKNOWN}".`}</p>
      <button disabled={busy || !isComplete(f)} onClick={() => void run({ url: "/api/v1/notes", key: "note-write", body: { projectId: projectId === "" ? null : projectId, ...f } },
        "The note is written. It stays in this installation until a person sends it.", { onOk: () => setF({ ...f, ...EMPTY }) })}>Write the note</button>
      {region}
    </div>
  );
}

/** Changes the text of a note that is not sent. The edit names the text that the person opened, so it never writes over another
 *  person's newer text. */
function NoteEdit({ note, modules, done }: { note: Note; modules: ModuleName[]; done: () => void }) {
  const { run, region, busy } = useAction({ lead: "Not changed: " });
  const [f, setF] = useState(fieldsOf(note));
  return (
    <div>
      <Fields f={f} set={setF} modules={modules} />
      <button disabled={busy || !isComplete(f)} onClick={() => void run({ url: `/api/v1/notes/${note.id}`, key: `note-edit:${note.id}`, stateful: true, method: "PUT", body: { expectedSha256: note.content_sha256, ...f } },
        (r) => ((r.data as { status?: string } | null)?.status === "unchanged" ? "Nothing changed: the text is the same." : "The note is changed. Make its preview again before you send it."),
        { onOk: done })}>Save the note</button>{" "}
      <button disabled={busy} onClick={done}>Close without saving</button>
      {region}
    </div>
  );
}

/** What a flag says: the line, and why it stops the send. */
export const flagWords = (f: NoteFlag): string => `Line ${f.line}: ${f.what}${f.code.startsWith("secret:") ? ` Rule: ${f.code.slice("secret:".length)}.` : ""}`;

/** What the preview says about the characters that draw nothing. They stop no send: an emoji and the text of some languages need them. A
 *  text can hold hundreds of different ones, so the first ten stand by name. */
export function unseenWords(u: NotePreview["unseen"]): string {
  const times = (n: number) => (n === 1 ? "1 time" : `${n} times`);
  const more = u.slice(10).reduce((n, x) => n + x.count, 0);
  return `The text has characters that draw nothing on a screen, and they leave with it: ${u.slice(0, 10).map((x) => `${x.character} (${times(x.count)})`).join(", ")}${more > 0 ? `, and others (${times(more)})` : ""}. An emoji and the text of some languages need them. If you do not expect them, write the text of the note again.`;
}

/** The preview: exactly the text that a send gives, with each flag. */
export function PreviewText({ p }: { p: NotePreview }) {
  return (
    <div data-note-preview>
      <p>{p.flags.length === 0 ? "This is exactly the text that leaves when you send. Nothing is flagged."
        : `Nothing is sent while a line is flagged, and nobody can ignore a flag. ${flaggedWords(p.notes.map((n) => n.state))}`}</p>
      {p.flags.length > 0 ? <ul data-note-flags>{p.flags.map((f, i) => <li key={i} data-note-flag={f.code}>{flagWords(f)}</li>)}</ul> : null}
      {p.unseen.length > 0 ? <p data-note-unseen>{unseenWords(p.unseen)}</p> : null}
      {p.files_left_out > 0 ? <p>The check for project content did not read {p.files_left_out === 1 ? "1 attachment" : `${p.files_left_out} attachments`} that
        {p.files_left_out === 1 ? " is" : " are"} too large, not text, or not in the file storage. Read the text with care.</p> : null}
      <pre aria-label="The exact text">{p.text}</pre>
    </div>
  );
}

/** Saves the text as a file, in the browser only. */
export function saveText(name: string, text: string) {
  const a = document.createElement("a"); const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);   // revoking at once can cancel the download (Firefox)
}

/** What the person does after a send: he opens the prefilled issue in his own browser, or saves the export file and sends it by email. */
export function SentText({ s }: { s: NoteSend }) {
  return (
    <div data-note-sent>
      <p>{s.issue_url ? <><a href={s.issue_url} target="_blank" rel="noopener noreferrer">Open the prefilled issue</a>. It opens in your browser with your own account, and nothing is filed until you submit it there. If the page is not found, your account has no access to that repository. Then use the export file. </>
        : `${s.no_issue === "too_long" ? "The text is too long for a prefilled issue." : "This installation names no origin repository, so there is no prefilled issue."} `}
        {exportWords(s.note_address)}{" "}
        <button onClick={() => saveText(s.file_name, s.text)}>Save the export file</button></p>
      <pre aria-label="The sent text">{s.text}</pre>
    </div>
  );
}

/** True when the shown preview can be sent: nothing is flagged, and nothing stops this installation from a send. */
export const canSend = (p: Pick<NotePreview, "flags">, sendStopped: string | null): boolean => p.flags.length === 0 && sendStopped === null;

/** The message for a settled send, from the server's answer: `unchanged` says that the notes were sent before. */
export const sendWords = (r: ApiResult): string => ((r.data as { status?: string } | null)?.status === "unchanged"
  ? "The notes were sent before, and their text is the same. Nothing changed."
  : (r.data as { issue_url?: string | null } | null)?.issue_url ? "Marked as sent. Now open the prefilled issue, or save the export file. Both are below." : "Marked as sent. Now save the export file and send it by email. The words below say where to send it.");

/** What the list says when the person selects more notes than one send has. */
export const tooManyWords = (n: number): string => `You selected ${n} notes, and one send has ${NOTE_LIMITS.batch} notes at most. Select fewer notes.`;

/** Reads the preview of the notes. A cut answer is a refusal with words (readAnswer). */
const readPreview = async (notes: Note[]): Promise<ApiResult> => readAnswer(await api(`/api/v1/notes/preview?notes=${notes.map((n) => n.id).join(",")}`));

/** The notes that the person reads. He selects one, or more of one module and version, and makes the preview. Then he can send. */
export function NoteList({ notes, more, older = false, modules, maySend, sendStopped = null, waits = false }: { notes: Note[]; more: boolean; older?: boolean; modules: ModuleName[]; maySend: boolean; sendStopped?: string | null; waits?: boolean }) {
  const { run, region, busy } = useAction({ lead: "Not done: " });
  const [picked, setPicked] = useState<string[]>([]); const [editing, setEditing] = useState<string | null>(null);
  const [preview, setPreview] = useState<NotePreview | null>(null); const [sent, setSent] = useState<NoteSend | null>(null);
  const newest = older ? <p><Link href="/notes">Show the newest notes</Link></p> : null;
  if (notes.length === 0) return <><p>{older ? "There is no older note that you read." : "There is no note that you read."}</p>{newest}</>;
  const clear = () => { setPreview(null); setSent(null); };
  const chosen = notes.filter((n) => picked.includes(n.id));
  const oneRelease = new Set(chosen.map((n) => `${n.module} ${n.module_version}`)).size === 1;
  const ids = preview?.notes.map((n) => n.id) ?? [];
  return (
    <div>
      {sendStopped !== null ? <p data-note-send-stopped>{sendStopped}</p> : null}
      {waits ? <p data-owner-waits>{OWNER_ACCESS_ENDED_WAITS}</p> : null}
      <ul data-notes>{notes.map((n) => (
        <li key={n.id} data-note-state={n.state}>
          <label><input type="checkbox" checked={picked.includes(n.id)} disabled={busy} onChange={(e) => { clear(); setPicked(e.target.checked ? [...picked, n.id] : picked.filter((x) => x !== n.id)); }} />{" "}
            <strong id={`note-${n.id}`}>{modules.find((m) => m.id === n.module)?.name ?? n.module} {n.module_version}: {n.place}</strong></label>
          <p>{NOTE_STATE_WORDS[n.state]}{n.sent_at ? ` by ${n.sent_by_name ?? "a person"} in the browser, ${when(n.sent_at)}` : ""}. {n.project_name ? `Project: ${n.project_name}.` : "No project."} Written
            by {n.written_by_name ?? "a person or an agent"}, {when(n.written_at)}{n.edited_at ? `; changed by ${n.edited_by_name ?? "a person or an agent"}, ${when(n.edited_at)}` : ""}.</p>
          {editing === n.id && n.state === "written" ? <NoteEdit key={n.content_sha256} note={n} modules={modules} done={() => { clear(); setEditing(null); }} />
            : n.state === "written" && !waits ? <button disabled={busy} aria-describedby={`note-${n.id}`} onClick={() => { clear(); setEditing(n.id); }}>Edit the note</button> : null}
        </li>))}</ul>
      {newest}
      {more ? <p data-notes-more>This page shows {notes.length} notes. <Link href={`/notes?before=${notes[notes.length - 1].id}`}>Show the older notes</Link></p> : null}
      <p>{chosen.length === 0 ? "Select a note to make its preview. You can select more than one note of the same module and version."
        : !oneRelease ? "One send has the notes of one module and one version. Change your selection." : chosen.length > NOTE_LIMITS.batch ? tooManyWords(chosen.length) : `Selected: ${chosen.length}.`}</p>
      <button disabled={busy || !oneRelease || chosen.length > NOTE_LIMITS.batch} onClick={() => { clear(); void run(readPreview(chosen),
        (r) => { const f = (r.data as NotePreview).flags.length; return f === 0 ? "The preview is below. Nothing is flagged." : `The preview is below. It has ${f} ${f === 1 ? "flag" : "flags"}, so it cannot be sent.`; },
        { refresh: false, onOk: (r) => setPreview(r.data as NotePreview) }); }}>Make the preview</button>
      {preview && !sent ? <>
        <PreviewText p={preview} />
        {maySend ? <button disabled={busy || !canSend(preview, sendStopped)} onClick={() => void run({ url: "/api/v1/notes/send", key: `note-send:${ids.join(",")}`, body: { notes: ids, textSha256: preview.text_sha256 } },
          sendWords, { onOk: (r) => setSent(r.data as NoteSend) })}>{preview.notes.every((n) => n.state === "sent") ? "Get the sent text again" : "Send this text"}</button> : waits ? null : <p>Only a person sends a note.</p>}
      </> : null}
      {sent ? <SentText s={sent} /> : null}
      {region}
    </div>
  );
}
