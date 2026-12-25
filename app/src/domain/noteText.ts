// The text of a module-improvement note that leaves the installation, and the declarations of a note (T-NOTE01-01; spec REQ-NOTE-01
// to REQ-NOTE-04; plan section 26). The screens and the server read this file, so it uses nothing of the server. The kit's
// sdd/tools/sdd_note.py makes the same text from a note file in a repository, so a note at the origin has one form.
import { MODULES } from "./modules";

/** The states of a note, in their order (note_state in migration improvement_notes, tested equal). */
export const NOTE_STATES = ["written", "sent"] as const;
export type NoteState = (typeof NOTE_STATES)[number];

/** The longest text of each field, in characters, and the most notes of one send (the checks of migration improvement_notes). */
export const NOTE_LIMITS = { version: 100, place: 500, text: 8000, batch: 20 } as const;
/** The longest text of one send, in characters. The time of the secret scan grows faster than the text, so a longer text is refused. */
export const SENT_TEXT_MAX = 30_000;
/** A line shorter than this is too common to show a copy: the project-content rule leaves it out (note_lines). */
export const COMPARED_LINE_MIN = 20;
/** Browsers and hosts cut a longer address, so such a send gives the export file only. */
export const ISSUE_ADDRESS_MAX = 8000;

/** A note, as note_json gives it. `content_sha256` is the digest of what it says: an edit and a send name the text they act on. */
export type Note = {
  id: string; project_id: string | null; project_name: string | null; module: string; module_version: string; place: string;
  problem: string; proposal: string; evidence: string; state: NoteState; content_sha256: string;
  written_by: string; written_by_name: string | null; written_at: string; edited_by: string | null; edited_by_name: string | null;
  edited_at: string | null; sent_by: string | null; sent_by_name: string | null; sent_at: string | null; sent_channel: "session" | null;
};
/** A note without its four texts, as the answer of a write and of an edit gives it (note_brief). The request log keeps each answer. */
export type NoteBrief = Omit<Note, "place" | "problem" | "proposal" | "evidence">;
/** `notes` has 200 notes at most, the newest first, and `more` says that the actor reads older ones (`before` gives them). `projects` are those where the actor writes a note. `reads_outside`: the actor reads the notes written outside a project (S). */
export type NotesView = { notes: Note[]; more: boolean; projects: { id: string; name: string }[]; reads_outside: boolean; may_write: boolean; may_send: boolean };
/** What the installation gives beside the notes: the version of its release, which is the version of each module (null when the build is not a
 *  release), and why no send is possible now (null when nothing stops it). */
export type NotesInstallation = { release_version: string | null; send_stopped: string | null };
/** What a writer gives as the version when nobody can read it. */
export const VERSION_UNKNOWN = "unknown";
/** What the preview flags on a line (counted from 1): a secret, with the rule that found it, a line of project content, or a character
 *  that can hide text. */
export type NoteFlag = { line: number; code: `secret:${string}` | "project-content" | "hiding-character"; what: string };
/** The preview. `text` is exactly the text that a send gives, when `flags` is empty. When the secret scan flags a line, `text` shows
 *  a mark in its place, so no secret goes to another screen or log. A character that can hide text is shown by its name. `unseen` counts the permitted
 *  characters that draw nothing: the person learns that they leave with the text, and they stop no send. A send names `text_sha256`, the
 *  digest of the text itself. */
export type NotePreview = { notes: { id: string; content_sha256: string; state: NoteState }[]; module: string; module_version: string; title: string; text: string;
  text_sha256: string; flags: NoteFlag[]; unseen: { character: string; count: number }[]; files_left_out: number };
/** The answer of a send. `issue_url` is null when the installation names no origin, or when the address is too long. `no_issue` then says
 *  which, and the export file holds the text. `note_address` is the email address that receives the export file (MODULE_NOTE_ADDRESS), or
 *  null when the installation has none. */
export type NoteSend = { status: "sent" | "unchanged"; notes: Pick<Note, "id" | "state" | "sent_at" | "sent_by_name" | "sent_channel">[]; title: string; text: string;
  text_sha256: string; issue_url: string | null; no_issue: "no_origin" | "too_long" | null; note_address: string | null; file_name: string };

/** The characters that can hide a part of a text on a screen. A write and an edit refuse them.
 *  - Each control character, but not the tab and not the end of a line.
 *  - The line separator U+2028 and the paragraph separator U+2029. Nobody types them, and a screen can show nothing for them.
 *  - Each direction character. The marks of right-to-left languages hide nothing, so they are permitted.
 *  - Each tag character: it carries text that no screen shows. The flags of some regions (Scotland) use them, so they are refused too.
 *  note_hides has the same list, tested equal, and the kit's sdd_note.py refuses the same. */
const HIDING: readonly (readonly [number, number])[] = [[0x0, 0x8], [0xb, 0x1f], [0x7f, 0x9f], [0x2028, 0x202e], [0x2066, 0x2069], [0xe0000, 0xe007f]];
const hides = (c: string): boolean => { const n = c.codePointAt(0)!; return HIDING.some(([from, to]) => n >= from && n <= to); };
const codePoint = (c: string) => `U+${c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")}`;
/** The names of these characters in a text, each one time, for example U+202E. */
export const hidingCharacters = (text: string): string[] => [...new Set([...text].filter(hides).map(codePoint))];
/** The text with each of these characters shown by its name, so that the preview hides nothing. */
export const withoutHiding = (text: string): string => [...text].map((c) => (hides(c) ? `[${codePoint(c)}]` : c)).join("");

/** The permitted characters that draw nothing: the default-ignorable characters of Unicode that HIDING does not have, and the annotation
 *  characters. An emoji and the text of some languages need them, so a note can hold them and the sent text keeps them. The ranges are
 *  written here, because JavaScript, SQL and Python can have different versions of Unicode (note_lines, tested equal; the kit's
 *  sdd_note.py has the same, note_unseen_cases.json). A note cannot hold U+2028 and U+2029 (HIDING). In a project
 *  file they are white space (SPACES). */
const UNSEEN: readonly (readonly [number, number])[] = [[0xad, 0xad], [0x34f, 0x34f], [0x61c, 0x61c], [0x115f, 0x1160], [0x17b4, 0x17b5], [0x180b, 0x180f], [0x200b, 0x200f],
  [0x2060, 0x2065], [0x206a, 0x206f], [0x3164, 0x3164], [0xfe00, 0xfe0f], [0xfeff, 0xfeff], [0xffa0, 0xffa0], [0xfff0, 0xfffb], [0x1bca0, 0x1bca3], [0x1d173, 0x1d17a], [0xe0080, 0xe0fff]];
const UNSEEN_CLASS = new RegExp(`[${UNSEEN.map(([from, to]) => `\\u{${from.toString(16)}}-\\u{${to.toString(16)}}`).join("")}]`, "gu");
/** The text as the two rules read it: without these characters, so that one of them in a key or in a line hides nothing from a rule. No
 *  end of a line is one of them, so each line keeps its number. */
export const withoutUnseen = (text: string): string => text.replace(UNSEEN_CLASS, "");
/** Each of these characters in a text by its name, with its count: the highest count first, then the order of the text. */
export function unseenCharacters(text: string): { character: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const c of text.match(UNSEEN_CLASS) ?? []) counts.set(c, (counts.get(c) ?? 0) + 1);
  return [...counts].map(([c, count]) => ({ character: codePoint(c), count })).sort((a, b) => b.count - a.count);
}

/** What the person does about a flag. A note that was sent does not change, so its way out is a new note (DEC-248 clause 4). The page
 *  and the refusal of the send give the same words. */
export function flaggedWords(states: readonly NoteState[]): string {
  const sent = states.filter((s) => s === "sent").length;
  if (sent === 0) return "Edit the note, then make the preview again.";
  if (sent < states.length) return "A note that was sent before cannot change. If a flagged line is in such a note, make the preview again without that note. If it is in another note, edit that note, then make the preview again.";
  return `${sent === 1 ? "This note was sent before, and its text" : "These notes were sent before, and their text"} cannot change. The text is not given again while a line is flagged. If the origin did not get it, write a new note without the flagged lines.`;
}

/** The modules a note can be about: each one of the module declaration, with its name for the form. */
export const noteModules = (): { id: string; name: string }[] => MODULES.map((m) => ({ id: m.id, name: m.name }));

/** What stands between two notes of one send. */
const NOTE_BREAK = "\n\n---\n\n";
type Said = Pick<Note, "module" | "module_version" | "place" | "problem" | "proposal" | "evidence">;
/** The text of each note in one send, in the order of the notes. */
export const noteParts = (notes: readonly Said[]): string[] =>
  notes.map((n, i) => [...(notes.length > 1 ? [`Note ${i + 1} of ${notes.length}`] : []), `Module: ${n.module} ${n.module_version}`, `Place: ${n.place}`, "",
    "Problem:", n.problem, "", "Proposal:", n.proposal, "", "Evidence:", n.evidence].join("\n"));
/** The title and the body of one note, or of one batch of one module and version. The writer's name and the time stay here: the
 *  person who sends shows the identity that he chooses. */
export function sentText(notes: readonly Said[]): { title: string; body: string } {
  const { module, module_version: version, place } = notes[0];
  return { title: notes.length === 1 ? `Module-improvement note: ${module} ${version}: ${place}` : `Module-improvement notes: ${module} ${version} (${notes.length} notes)`,
    body: `${noteParts(notes).join(NOTE_BREAK)}\n` };
}
/** The one text that the preview shows, the scan and the rule read, and the export file holds. */
export const previewText = (t: { title: string; body: string }): string => `${t.title}\n\n${t.body}`;
/** The place in `notes` of the note that each line of the preview text comes from, or null for a line of no note. The title of a send
 *  of one note holds the place of that note. */
export function noteOfLine(notes: readonly Said[]): (number | null)[] {
  const between = Array<null>(NOTE_BREAK.split("\n").length - 2).fill(null);
  return [notes.length === 1 ? 0 : null, null, ...noteParts(notes).flatMap((p, k) => [...(k > 0 ? between : []), ...p.split("\n").map(() => k)])];
}

const SPACES = /[\t\n\v\f\r \u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]+/g;   // the class of note_lines, tested equal
/** A person often pastes a line with the mark of a list, a quote or a heading, so the marks at the start are removed. */
const MARKS = /^(?:> ?|(?:[-*+]|#{1,6}|[0-9]{1,3}[.)]) )+/;
/** A line as the project-content rule compares it, after withoutUnseen: white space is one space, and the ends and the marks at the start are removed. */
const comparedLine = (line: string): string => line.replace(SPACES, " ").replace(/^ | $/g, "").replace(MARKS, "");
/** The lines of a text that the rule compares, as note_lines gives them: each line, and each cell of a Markdown table row, that is
 *  not too short. The characters that draw nothing are removed first. */
export function comparedLines(text: string): string[] {
  return withoutUnseen(text).split("\n").flatMap((l) => [l, ...(/^\s*\|/.test(l) ? l.split(/(?<!\\)\|/).map((c) => c.replaceAll("\\|", "|")) : [])])
    .map(comparedLine).filter((l) => [...l].length >= COMPARED_LINE_MIN);
}

/** What the person does with the export file (DEC-589). The kit's sdd_note.py says the same (by_email). */
export const exportWords = (address: string | null): string => (address !== null ? `Save the export file and send it by email to ${address}.`
  : "Save the export file. This installation names no email address for notes, so ask the person who operates it where to send the file.");

/** The address of a prefilled issue at the origin repository (moduleOrigin in installation.ts), or why there is none. */
export function issueAddress(origin: string | null, t: { title: string; body: string }): Pick<NoteSend, "issue_url" | "no_issue"> {
  if (origin === null) return { issue_url: null, no_issue: "no_origin" };
  const part = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  const url = `${origin}/issues/new?title=${part(t.title)}&body=${part(t.body)}`;
  return url.length > ISSUE_ADDRESS_MAX ? { issue_url: null, no_issue: "too_long" } : { issue_url: url, no_issue: null };
}
