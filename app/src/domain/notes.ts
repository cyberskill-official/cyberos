// Module-improvement notes on the server (T-NOTE01-01; spec REQ-NOTE-01 to REQ-NOTE-04, AC-NOTE-01; plan section 26; migration
// improvement_notes). Security-sensitive: this file decides whether a text can leave the installation.
//
// The database holds the notes and decides who reads, writes and sends them. This file makes the preview: the exact text, the
// secret scan (noteScan.ts) and the project-content rule (note_content_lines). A send makes the preview again from the notes as they
// are now, and refuses each flag and each text that is not the one the person saw. No caller sets a flag aside.
//
// The installation makes no request to the origin or to any other host: the answer of a send holds the text and the address, and
// the person opens it in his own browser. The only reads here are the database and the installation's own file storage.
import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { InstallationConfigError, moduleOrigin, noteAddress, releaseVersion } from "@/config/installation";
import { currentChannel } from "@/db/channel";
import { DomainError, fromPostgres, SERVICE_CODES, serviceRefusal } from "./errors";
import { GOD_NOT_A_RULE_CODES } from "./god";
import { secretFlags } from "./noteScan";
import { comparedLines, flaggedWords, hidingCharacters, issueAddress, noteOfLine, previewText, sentText, SENT_TEXT_MAX, unseenCharacters, withoutHiding, type Note, type NoteBrief, type NoteFlag, type NotePreview, type NotesInstallation, type NotesView,
  type NoteSend } from "./noteText";
import { replayed } from "./projections";
import { EVIDENCE_BUCKET, logStorageError, storageUnavailable } from "./readpaths";

async function call<T>(db: SupabaseClient, fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw fromPostgres(error);
  return data as T;
}
const sha256 = (s: string | Uint8Array) => createHash("sha256").update(s).digest("hex");

type Fields = { module: string; moduleVersion: string; place: string; problem: string; proposal: string; evidence: string };
type Written = { status: "written" | "edited" | "unchanged"; note: NoteBrief };
const fieldArgs = (f: Fields) => ({ p_module: f.module, p_module_version: f.moduleVersion, p_place: f.place, p_problem: f.problem, p_proposal: f.proposal, p_evidence: f.evidence });

/** The setting that stops each send while it is not correct, by its code, or null. */
function sendStop(): "core:note_origin_malformed" | "core:note_address_malformed" | null {
  for (const [read, code] of [[moduleOrigin, "core:note_origin_malformed"], [noteAddress, "core:note_address_malformed"]] as const) {
    try { read(); } catch (e) { if (!(e instanceof InstallationConfigError)) throw e; return code; }
  }
  return null;
}
/** What the installation gives beside the notes. The page and the list say that a setting of the send is not correct before a
 *  person presses a control, and not only when he sends. */
export function notesInstallation(): NotesInstallation {
  const stop = sendStop();
  return { release_version: releaseVersion(), send_stopped: stop && SERVICE_CODES[stop] };
}
export const notesView = async (db: SupabaseClient, a: { actorId: string; projectId: string | null; before: string | null }): Promise<NotesView & NotesInstallation> =>
  ({ ...(await call<NotesView>(db, "notes_view", { p_actor: a.actorId, p_project: a.projectId, p_before: a.before })), ...notesInstallation() });
export const noteView = (db: SupabaseClient, a: { noteId: string; actorId: string }) =>
  call<Note | null>(db, "note_view", { p_note: a.noteId, p_actor: a.actorId });
export const writeNote = (db: SupabaseClient, a: Fields & { projectId: string | null; actorId: string; requestId: string }) =>
  call<Written>(db, "write_note", { p_project: a.projectId, ...fieldArgs(a), p_actor: a.actorId, p_request_id: a.requestId });
export const editNote = (db: SupabaseClient, a: Fields & { noteId: string; expectedSha256: string; actorId: string; requestId: string }) =>
  call<Written>(db, "edit_note", { p_note: a.noteId, p_expected_sha256: a.expectedSha256, ...fieldArgs(a), p_actor: a.actorId, p_request_id: a.requestId });

/** A file that is larger is not read for the project-content rule, as in the kit (sdd_note.py FILE_MAX). */
export const COMPARED_FILE_MAX = 2 * 1024 * 1024;
/** How long one preview reads files that have no digests yet. The digests stay stored, so the next preview goes on from there. */
const READ_FILES_MS = 20_000;
const READ_AT_ONCE = 6;
/** The digest of a compared line, as note_content_lines computes it: the first 32 characters of the SHA-256. */
const lineDigest = (line: string) => sha256(line).slice(0, 32);

type FileToRead = { sha256: string; size_bytes: number; storage_path: string };
/** The text of a file: UTF-8, or UTF-16 with its mark at the start. Null when the bytes are not text. */
function fileText(b: Uint8Array): string | null {
  const form = b[0] === 0xff && b[1] === 0xfe ? "utf-16le" : b[0] === 0xfe && b[1] === 0xff ? "utf-16be" : "utf-8";
  try { const t = new TextDecoder(form, { fatal: true }).decode(b); return t.includes("\0") ? null : t; } catch { return null; }
}
/** Reads one stored file and stores the digests of its lines. A file that is too large or is not text is stored as left out, and the
 *  preview says how many those are. When the storage does not answer, the preview is refused. When it answers that the file is not
 *  there, or gives other bytes, no later try can read the file, so the preview goes on and counts it. Nothing is stored about such a
 *  file: after a repair, the next preview reads it. False means that the file is lost. */
async function readFileLines(db: SupabaseClient, f: FileToRead): Promise<boolean> {
  let lines: string[] = []; let leftOut = Number(f.size_bytes) > COMPARED_FILE_MAX;
  if (!leftOut) {
    const { data, error } = await db.storage.from(EVIDENCE_BUCKET).download(f.storage_path);
    const bytes = error || !data ? null : new Uint8Array(await data.arrayBuffer());
    if (!bytes || sha256(bytes) !== f.sha256) {
      logStorageError("read of an attachment for the preview of a note", error);
      if (!bytes && (!error || storageUnavailable(error)))
        throw serviceRefusal("core:storage_unavailable", "The preview compares the note with the attachments, and one of them could not be read; try again later.");
      return false;
    }
    const text = fileText(bytes);
    if (text === null) leftOut = true; else lines = comparedLines(text);
  }
  await call(db, "record_object_lines", { p_sha256: f.sha256, p_line_digests: [...new Set(lines.map(lineDigest))], p_left_out: leftOut });
  return true;
}

/** The notes to preview, after each stored file that the rule reads has its digests, and how many of those files are lost. */
async function notesToPreview(db: SupabaseClient, a: { noteIds: string[]; actorId: string }): Promise<{ notes: Note[]; lost: number }> {
  const end = Date.now() + READ_FILES_MS; const lost: string[] = [];
  for (;;) {
    const s = await call<{ notes: Note[]; files: FileToRead[] }>(db, "note_preview", { p_notes: a.noteIds, p_actor: a.actorId, p_lost: lost });
    if (s.files.length === 0) return { notes: s.notes, lost: lost.length };
    for (let i = 0; i < s.files.length; i += READ_AT_ONCE) {
      if (Date.now() > end) throw serviceRefusal("core:note_files_unread");
      await Promise.all(s.files.slice(i, i + READ_AT_ONCE).map(async (f) => { if (!(await readFileLines(db, f))) lost.push(f.sha256); }));
    }
  }
}

/** The refusal of an input of the wrong shape, with its declared code. */
export const inputShape = (what: string) => new DomainError("UNPROCESSABLE", `[core:input_shape] ${GOD_NOT_A_RULE_CODES["core:input_shape"]} Detail: ${what}`);

/** The SQLSTATE of a statement that the database stopped because of its time limit. */
const STATEMENT_STOPPED = "57014";
/** The compared lines of each note that a project record or a stored file holds, and the number of files that the rule did not read. */
async function projectContent(db: SupabaseClient, a: { noteIds: string[]; actorId: string }, lines: string[][]): Promise<{ found: string[][]; files_left_out: number }> {
  const { data, error } = await db.rpc("note_content_lines", { p_notes: a.noteIds, p_lines: lines, p_actor: a.actorId });
  if (error?.code === STATEMENT_STOPPED) throw serviceRefusal("core:note_check_too_slow", "Try again later, or select fewer notes. If it happens each time, tell the operator.");
  if (error) throw fromPostgres(error);
  return data as { found: string[][]; files_left_out: number };
}

/** The text that a send of the notes gives, and every flag on it (REQ-NOTE-02). Nothing leaves here, and nothing is marked. */
async function check(db: SupabaseClient, a: { noteIds: string[]; actorId: string }): Promise<{ preview: NotePreview; notes: Note[] }> {
  if (new Set(a.noteIds).size !== a.noteIds.length) throw inputShape("each note is named one time");
  const { notes, lost } = await notesToPreview(db, a);
  const { module, module_version } = notes[0];
  if (notes.some((n) => n.module !== module || n.module_version !== module_version)) throw inputShape("the notes of one send are of one module and one version");
  const said = sentText(notes); const text = previewText(said);
  if (text.length > SENT_TEXT_MAX) throw inputShape(`the text of one send has at most ${SENT_TEXT_MAX} characters; send fewer notes`);
  const lines = text.replace(/\n$/, "").split("\n");
  // What the rule compares for each line of the text: the line, its table cells, and the place of the note, which stands after a label.
  // Each line belongs to one note. The rule compares it with the sources of that note only.
  const of = noteOfLine(notes);
  const compared = lines.map((l, i) => { const k = of[i]; return k === null ? [] : [...comparedLines(l), ...(l.includes(notes[k].place) ? comparedLines(notes[k].place) : [])]; });
  const content = await projectContent(db, a, notes.map((_, k) => [...new Set(compared.filter((_, i) => of[i] === k).flat())]));
  const found = content.found.map((x) => new Set(x));
  const secrets = secretFlags(text);
  const flags: NoteFlag[] = [
    ...secrets.flatMap((s) => Array.from({ length: s.to - s.from + 1 }, (_, i): NoteFlag => ({ line: s.from + i, code: `secret:${s.rule}`, what: "The secret scan finds a possible secret." }))),
    ...compared.flatMap((c, i): NoteFlag[] => (c.some((x) => found[of[i]!].has(x)) ? [{ line: i + 1, code: "project-content", what: "A project record or an attachment holds this line." }] : [])),
    ...lines.flatMap((l, i): NoteFlag[] => { const c = hidingCharacters(l); return c.length > 0 ? [{ line: i + 1, code: "hiding-character", what: `This line has a character that can hide text: ${c.join(", ")}. Write the line again.` }] : []; }),
  ].sort((x, y) => x.line - y.line);
  const hidden = new Set(secrets.flatMap((s) => Array.from({ length: s.to - s.from + 1 }, (_, i) => s.from + i)));
  const shown = flags.length === 0 ? text : `${lines.map((l, i) => (hidden.has(i + 1) ? HIDDEN_LINE : withoutHiding(l))).join("\n")}\n`;
  return { notes, preview: { notes: notes.map((n) => ({ id: n.id, content_sha256: n.content_sha256, state: n.state })), module, module_version,
    title: hidden.has(1) ? HIDDEN_LINE : withoutHiding(said.title), text: shown, text_sha256: sha256(text), flags, unseen: unseenCharacters(text), files_left_out: Number(content.files_left_out) + lost } };
}
/** What the preview shows in the place of a line that the secret scan flags. */
export const HIDDEN_LINE = "[this line is hidden: the secret scan flags it]";

export const previewNotes = async (db: SupabaseClient, a: { noteIds: string[]; actorId: string }): Promise<NotePreview> => (await check(db, a)).preview;

type Sent = { status: "sent" | "unchanged"; notes: Note[] };
/** The answer of a send, made from the stored answer of send_notes, so a repeated request gets the same text. */
function sendAnswer(s: Sent, origin: string | null): NoteSend {
  const said = sentText(s.notes); const text = previewText(said); const { module, module_version } = s.notes[0];
  return { status: s.status, notes: s.notes.map(({ id, state, sent_at, sent_by_name, sent_channel }) => ({ id, state, sent_at, sent_by_name, sent_channel })), title: said.title, text,
    text_sha256: sha256(text), ...issueAddress(origin, said), note_address: noteAddress(), file_name: `improvement-note-${module}-${module_version}.txt` };
}

/** A person sends the notes: the text of the preview, when it still is the text and nothing flags it (REQ-NOTE-02). A repeated
 *  request gets the first answer, so the stored answer is looked for before the checks and again before each refusal of them.
 *  Only the signed-in browser session sends (REQ-CH-06, DEC-574). The reader refuses a credential on the route before this. The check
 *  here holds for each other caller, before a stored answer. */
export async function sendNotes(db: SupabaseClient, a: { noteIds: string[]; textSha256: string; actorId: string; requestId: string }): Promise<NoteSend> {
  if (currentChannel() !== "session") throw new DomainError("FORBIDDEN", `[core:note_send_needs_session] ${GOD_NOT_A_RULE_CODES["core:note_send_needs_session"]}`);
  const stop = sendStop(); if (stop) throw serviceRefusal(stop);   // before a note is marked
  const origin = moduleOrigin();
  const first = () => replayed<Sent>(db, a.requestId, "send_notes", a.actorId);
  const before = await first(); if (before) return sendAnswer(before, origin);
  const refuse = async (e: DomainError): Promise<NoteSend> => { const done = await first(); if (done) return sendAnswer(done, origin); throw e; };
  const { preview, notes } = await check(db, a);
  if (preview.flags.length > 0) {
    return refuse(new DomainError("CONFLICT", `[core:note_flagged] ${GOD_NOT_A_RULE_CODES["core:note_flagged"]} ${flaggedWords(preview.notes.map((n) => n.state))} Detail: ${
      preview.flags.map((f) => `line ${f.line}: ${f.code}`).join("; ").slice(0, 500)}`));
  }
  if (preview.text_sha256 !== a.textSha256) return refuse(new DomainError("STALE", `[core:note_changed] ${GOD_NOT_A_RULE_CODES["core:note_changed"]} Make the preview again and check the text.`));
  return sendAnswer(await call<Sent>(db, "send_notes", { p_notes: a.noteIds, p_sha256s: notes.map((n) => n.content_sha256), p_actor: a.actorId, p_request_id: a.requestId }), origin);
}
