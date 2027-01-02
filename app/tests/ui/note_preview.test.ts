// T-NOTE01-01 deciding evidence, the scan and the screens (plan section 6 row NOTE-01; spec REQ-NOTE-02, REQ-NOTE-04, AC-NOTE-01). The
// secret rules are those of the gate's gitleaks configuration, exported into a file that is current. The scan finds a secret in plain
// text and in encoded text, and its time on a long hostile text has a limit. The preview screen shows the exact text and each flag, and
// offers no send while a line is flagged. After a send it offers the prefilled issue as a link and the export file.
import { describe, it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { Script } from "node:vm";
import { createElement, type ReactElement } from "react";
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import { rulesText } from "../../scripts/gitleaks-rules.mjs";
import rules from "@/domain/noteSecretRules.json";
import unseen from "../support/note_unseen_cases.json";
import addressCases from "../support/note_address_cases.json";
import { InstallationConfigError, moduleOrigin, noteAddress } from "@/config/installation";
import { releaseOfBuild } from "@/config/release";
import { MODULES } from "@/domain/modules";
import { secretFlags } from "@/domain/noteScan";
import { exportWords, ISSUE_ADDRESS_MAX, issueAddress, NOTE_STATES, noteModules, sentText, SENT_TEXT_MAX, type Note, type NotePreview, type NoteSend } from "@/domain/noteText";
import { OWNER_ACCESS_ENDED_WAITS } from "@/ui/ownerAccessEnded";
import { canSend, fieldsOf, flagWords, isComplete, NOTE_STATE_WORDS, NoteForm, NoteList, PreviewText, SentText, sendWords, tooManyWords, unseenWords } from "@/app/notes/NoteForms";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const html = (el: ReactElement) => renderToStaticMarkup(el);
// synthetic keys, made here from parts, so this file holds none
const AWS = ["AK", "IA", "Q7M2X5RT3VNPK6WZ"].join(""); const PEM = (kind: string) => `-----${kind} PRIVATE KEY-----`;
const ids = (text: string) => secretFlags(text).map((x) => x.rule);

describe("the exported rules (AC-NOTE-01: the scan of the gate)", () => {
  it("noteSecretRules.json is the export of .github/gitleaks.toml as it is now", () => {
    expect(readFileSync("src/domain/noteSecretRules.json", "utf8")).toBe(rulesText(readFileSync("../.github/gitleaks.toml", "utf8")));
    expect(rules.rules.length).toBeGreaterThan(200);
  });
});

describe("the secret scan", () => {
  it("finds a key, a private key over more than one line, and an assigned secret, with the lines", () => {
    expect(secretFlags(`one\ntwo ${AWS} end\nthree`)).toEqual([{ from: 2, to: 2, rule: "aws-access-token" }]);
    const pem = secretFlags(`a\n${PEM("BEGIN")}\n${"QUJDREVGR0hJSktMTU5PUFFSU1RVVldYWVo".repeat(2)}\n${PEM("END")}\nz`);
    expect(pem.some((x) => x.rule === "private-key" && x.from === 2 && x.to >= 3)).toBe(true);
    expect(ids(`api_${"key"} = "${["q7Zp2Lm9", "Xv4Rt6Wb", "8Nc3Hd5K"].join("")}"`)).toContain("generic-api-key");
  });
  it("finds a key inside base64, hexadecimal and percent-encoded text", () => {
    for (const s of [Buffer.from(`key ${AWS} ok`).toString("base64"), Buffer.from(`key ${AWS} ok`).toString("hex"), [...`key ${AWS} ok`].map((c) => `%${c.charCodeAt(0).toString(16)}`).join("")])
      expect([s.slice(0, 12), ids(`x\nvalue ${s} y`)]).toEqual([s.slice(0, 12), expect.arrayContaining(["aws-access-token"])]);
  });
  it("finds a key that has a character that draws nothing inside it, and one that only the text as written has", () => {
    const blocks = unseen.key_splits.map(({ character, at }) => { const l = PEM("BEGIN"); return `a\n${l.slice(0, at)}${String.fromCodePoint(parseInt(character.slice(2), 16))}${l.slice(at)}\n${"QUJDREVGR0hJSktMTU5PUFFSU1RVVldYWVo".repeat(2)}\n${PEM("END")}`; });
    for (const [i, b] of blocks.entries()) expect([unseen.key_splits[i], secretFlags(b).filter((x) => x.rule === "private-key").map((x) => x.from)]).toEqual([unseen.key_splits[i], [2]]);
    const encoded = Buffer.from(`key ${AWS} ok`).toString("base64"); expect(ids(`value ${encoded.slice(0, 5)}\u2060${encoded.slice(5)} y`)).toContain("aws-access-token");
    expect(secretFlags(`one\ntwo \u200b${AWS} end`)).toEqual([{ from: 2, to: 2, rule: "aws-access-token" }]);   // one flag, not one for each form
    expect(ids(`word\u200b${AWS}`)).toEqual(["aws-access-token"]);   // without the character, the key is a part of a longer word
  });
  it("gives no flag for ordinary text of a note", () => {
    expect(secretFlags("The button on /admin has no label.\nSee docs/guide/agent.md and commit 2833902c8.\nThe key of the map is not shown.")).toEqual([]);
  });
  it("ends in a few seconds on the longest text with hostile repeats", () => {
    for (const s of ["curl -u ", "key ", PEM("BEGIN"), "QUFB", "secret\n"]) {
      const t = performance.now(); secretFlags(s.repeat(Math.ceil(SENT_TEXT_MAX / s.length)).slice(0, SENT_TEXT_MAX));
      expect([s, performance.now() - t < 20_000]).toEqual([s, true]);   // about 2 seconds on an idle machine
    }
  }, 120_000);
});

describe("no exported rule is slow on a hostile text (review H-1)", () => {
  // A V8 time limit stops a regular expression that backtracks without end, so a bad rule fails the test and does not hang it.
  const LIMIT_MS = 15_000; const script = new Script("globalThis.slowScan()"); const g = globalThis as { slowScan?: () => unknown };
  const stopped = (text: string): boolean => {
    g.slowScan = () => secretFlags(text);
    try { script.runInThisContext({ timeout: LIMIT_MS }); return false; } catch (e) { if ((e as { code?: string }).code !== "ERR_SCRIPT_EXECUTION_TIMEOUT") throw e; return true; } finally { delete g.slowScan; }
  };
  const CHARACTERS = ["\t", "\n", "\r", ...Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i))];
  /** The two ends of a line, the space, and one character for each different way that the sets of the rule take a character. */
  const fillers = (regex: string): string[] => {
    const sets = [...new Set(regex.match(/\[(?:\\.|[^\]\\])+\]|\\[wd]/g) ?? [])].map((x) => new RegExp(`^${x}$`)); const kinds = new Map<string, string>();
    for (const c of CHARACTERS) { const k = sets.map((x) => Number(x.test(c))).join(""); if (!kinds.has(k)) kinds.set(k, c); }
    return [...new Set(["\r", "\n", " ", ...kinds.values()])];
  };
  const hex = (c: string, n: number) => c.charCodeAt(0).toString(16).padStart(n, "0");
  const full = (start: string, part: string) => start + part.repeat(Math.floor((SENT_TEXT_MAX - start.length) / part.length));
  const FORMS: Record<string, (start: string, c: string) => string> = { plain: full, percent: (s, c) => full(s, `%${hex(c, 2)}`), unicode: (s, c) => full(s, `\\u${hex(c, 4)}`),
    base64: (s, c) => Buffer.from(s + c.repeat(SENT_TEXT_MAX * 3 / 4 - s.length)).toString("base64") };
  for (const [form, make] of Object.entries(FORMS)) {
    it(`each of the rules ends in time on its keyword and the longest repeat of a character that it takes: ${form}`, () => {
      const seen = new Set<string>(); const slow: string[] = [];
      for (const r of rules.rules) for (const c of fillers(r.regex)) {
        const text = make(r.keywords[0], c); if (seen.has(text)) continue; seen.add(text);
        expect(text.length).toBeLessThanOrEqual(SENT_TEXT_MAX);
        if (stopped(text)) { slow.push(`${r.id} ${JSON.stringify(c)}`); if (slow.length > 2) break; }
      }
      expect(slow).toEqual([]); expect(seen.size).toBeGreaterThan(rules.rules.length);
    }, 600_000);
  }
  it("a text with the line ends of another system gives the same rules and lines, plain and encoded", () => {
    const text = `one\ncurl \\\n -H "Authorization: Bearer ${["q7Zp2Lm9", "Xv4Rt6Wb", "8Nc3Hd5K"].join("")}" https://code.example.test\nkey ${AWS}\nlast`; const flags = secretFlags(text);
    expect(flags.map((x) => x.rule)).toEqual(expect.arrayContaining(["curl-auth-header", "aws-access-token"]));
    expect(secretFlags(text.replaceAll("\n", "\r\n"))).toEqual(flags);
    const apart = `adafruit_${"key"} =\n\n\n${["q7zp2lm9", "xv4rt6wb", "8nc3hd5k", "j2fs9gty"].join("")} end`; expect(ids(apart)).toContain("adafruit-api-key");   // the rule takes 5 characters between
    expect(secretFlags(apart.replaceAll("\n", "\r\n"))).toEqual(secretFlags(apart));
    const encoded = (s: string) => ids([...s].map((c) => `%${hex(c, 2)}`).join("")).sort();
    expect(encoded(text.replaceAll("\n", "\r\n"))).toEqual(encoded(text)); expect(encoded(text.replaceAll("\n", "\r"))).toEqual(encoded(text)); expect(encoded(text).length).toBeGreaterThan(1);
  });
});

describe("the declaration", () => {
  it("the tools that write a note take each module of the installation, and no other", () => {
    for (const t of MODULES.flatMap((m) => m.tools ?? []).filter((x) => x.name === "note_write" || x.name === "note_edit"))
      expect([...t.inputSchema.properties.module.enum!].sort()).toEqual(noteModules().map((m) => m.id).sort());
  });
  it("no tool sends a note (REQ-NOTE-02: a person sends)", () => {
    expect(MODULES.flatMap((m) => m.tools ?? []).filter((t) => t.route.startsWith("/api/v1/notes")).map((t) => t.name).sort()).toEqual(["note_edit", "note_preview", "note_write", "notes_list"]);
  });
});

describe("the address of the prefilled issue", () => {
  const said = { module: "sdd", module_version: "1", place: "p", problem: "a & b = c #1 ?\n'x' (y) *", proposal: "p", evidence: "e" };
  const origin = "https://code.example.test/origin/modules";
  it("the origin is installation configuration: https only, none by default (AC-DIST-06)", () => {
    expect(moduleOrigin({})).toBeNull(); expect(moduleOrigin({ MODULE_ORIGIN: ` ${origin}/ ` })).toBe(origin);
    for (const bad of ["http://code.example.test/x", "javascript:alert(1)", `${origin}?a=1`, `${origin}#a`, "https://u:p@code.example.test/x", "origin", "https://code.example.test", "https://code.example.test/", "https://code.example.test//"]) expect(() => moduleOrigin({ MODULE_ORIGIN: bad }), bad).toThrow(InstallationConfigError);
  });
  it("the email address for notes is installation configuration: one address, none by default (T-NOTE01-03; REQ-NOTE-02)", () => {
    expect(noteAddress({})).toBeNull(); expect(noteAddress({ MODULE_NOTE_ADDRESS: "  " })).toBeNull(); expect(noteAddress({ MODULE_NOTE_ADDRESS: " notes@example.com " })).toBe("notes@example.com");
    // the cases that the kit's test_notes.py also reads
    for (const a of addressCases.accepted) expect(noteAddress({ MODULE_NOTE_ADDRESS: a })).toBe(a);
    for (const a of addressCases.refused) {
      const refused = () => noteAddress({ MODULE_NOTE_ADDRESS: a });
      expect(refused, a).toThrow(InstallationConfigError); expect(refused, a).toThrow("installation configuration: MODULE_NOTE_ADDRESS is malformed (one email address, with no name)");
    }
  });
  it("the address holds the exact text", () => {
    const t = sentText([said]); const u = new URL(issueAddress(origin, t).issue_url!); expect(`${u.origin}${u.pathname}`).toBe(`${origin}/issues/new`);
    expect([u.searchParams.get("title"), u.searchParams.get("body")]).toEqual([t.title, t.body]);
  });
  it("there is none with no origin and for a text that is too long, and the answer says why", () => {
    expect(issueAddress(null, sentText([said]))).toEqual({ issue_url: null, no_issue: "no_origin" });
    expect(issueAddress(origin, sentText([{ ...said, evidence: "x".repeat(ISSUE_ADDRESS_MAX) }]))).toEqual({ issue_url: null, no_issue: "too_long" });
  });
});

const modules = noteModules();
const aNote = (o: Partial<Note> = {}): Note => ({ id: "n1", project_id: "p1", project_name: "Example project", module: "sdd", module_version: "1.0", place: "the screen", problem: "a", proposal: "b", evidence: "c",
  state: "written", content_sha256: "0".repeat(64), written_by: "u1", written_by_name: "Build agent", written_at: "2026-12-24T08:00:00Z", edited_by: null, edited_by_name: null, edited_at: null,
  sent_by: null, sent_by_name: null, sent_at: null, sent_channel: null, ...o });
const aPreview = (o: Partial<NotePreview> = {}): NotePreview => ({ notes: [{ id: "n1", content_sha256: "0".repeat(64), state: "written" }], module: "sdd", module_version: "1.0", title: "T", text: "T\n\nbody <b>\n",
  text_sha256: "1".repeat(64), flags: [], unseen: [], files_left_out: 0, ...o });

describe("the screens (REQ-NOTE-02; DEC-248 clauses 4 and 5)", () => {
  it("each state has its words, and the list shows the server's state, the writer and the sender", () => {
    expect(Object.keys(NOTE_STATE_WORDS)).toEqual([...NOTE_STATES]);
    const h = html(createElement(NoteList, { notes: [aNote(), aNote({ id: "n2", state: "sent", sent_at: "2026-12-24T09:00:00Z", sent_by_name: "A person" })], more: false, modules, maySend: true }));
    expect(h).toContain("Not sent. Project: Example project. Written"); expect(h).toContain("Sent by A person in the browser, "); expect(h).toContain("by Build agent");
    expect(h.match(/Edit the note/g)).toHaveLength(1);   // a sent note has no edit control
    expect(h).not.toContain(">Send<");                   // no send before a preview
    expect(h).not.toContain("data-notes-more");
    expect(html(createElement(NoteList, { notes: [aNote()], more: true, modules, maySend: true }))).toContain('<a href="/notes?before=n1">Show the older notes</a>');
    const old = html(createElement(NoteList, { notes: [aNote()], more: false, older: true, modules, maySend: true })); expect(old).toContain('<a href="/notes">Show the newest notes</a>'); expect(old).not.toContain("data-notes-more");
    expect(html(createElement(NoteList, { notes: [], more: false, older: true, modules, maySend: true }))).toContain('<a href="/notes">Show the newest notes</a>');
    expect(html(createElement(NoteList, { notes: [aNote()], more: false, modules, maySend: true, sendStopped: "The setting is not correct." }))).toContain("<p data-note-send-stopped=\"true\">The setting is not correct.</p>");
    expect(tooManyWords(21)).toBe("You selected 21 notes, and one send has 20 notes at most. Select fewer notes.");
  });
  it("the preview shows the exact text and each flag, and no control that sets a flag aside", () => {
    const clean = html(createElement(PreviewText, { p: aPreview() })); expect(clean).toContain("T\n\nbody &lt;b&gt;\n"); expect(clean).toContain("Nothing is flagged");
    expect(html(createElement(PreviewText, { p: aPreview() }))).not.toContain("data-note-unseen");
    expect(html(createElement(PreviewText, { p: aPreview({ unseen: [{ character: "U+200D", count: 2 }, { character: "U+FE0F", count: 1 }] }) }))).toContain("they leave with it: U+200D (2 times), U+FE0F (1 time). An emoji");
    expect(unseenWords(Array.from({ length: 12 }, (_, i) => ({ character: `U+E01${(i + 16).toString(16)}`, count: 1 })))).toMatch(/U\+E0119 \(1 time\), and others \(2 times\)\. An emoji/);
    const h = html(createElement(PreviewText, { p: aPreview({ files_left_out: 1, flags: [{ line: 3, code: "secret:aws-access-token", what: "The secret scan finds a possible secret." }, { line: 4, code: "project-content", what: "A project record or an attachment holds this line." }] }) }));
    expect(h).toContain("Line 3: The secret scan finds a possible secret. Rule: aws-access-token."); expect(h).toContain("Line 4: A project record");
    expect(h).toContain("nobody can ignore a flag"); expect(h).toContain("did not read 1 attachment"); expect(h).toContain("too large, not text, or not in the file storage"); expect(h).not.toMatch(/<button|<input|<a /);
    expect(h).toContain("Edit the note, then make the preview again.");
    const sent = html(createElement(PreviewText, { p: aPreview({ notes: [{ id: "n1", content_sha256: "0".repeat(64), state: "sent" }], flags: [{ line: 4, code: "project-content", what: "X." }] }) }));
    expect(sent).toContain("This note was sent before, and its text cannot change."); expect(sent).toContain("write a new note"); expect(sent).not.toContain("Edit the note");
    expect(flagWords({ line: 2, code: "project-content", what: "X." })).toBe("Line 2: X.");
  });
  it("a preview can be sent only when nothing is flagged and nothing stops the installation from a send", () => {
    const flag = { line: 1, code: "project-content" as const, what: "X." };
    expect([canSend(aPreview(), null), canSend(aPreview(), "The setting is not correct."), canSend(aPreview({ flags: [flag] }), null)]).toEqual([true, false, false]);
  });
  it("after a send: a link that the person opens in his own browser, and the export file; too long gives the file only", () => {
    const s: NoteSend = { status: "sent", notes: [], title: "T", text: "T\n\nb\n", text_sha256: "1", issue_url: "https://code.example.test/origin/modules/issues/new?title=T", no_issue: null, note_address: "notes@example.com", file_name: "f.txt" };
    const h = html(createElement(SentText, { s })); expect(h).toMatch(/<a href="https:\/\/code\.example\.test[^"]+" target="_blank" rel="noopener noreferrer">/); expect(h).toContain("Save the export file"); expect(h).toContain("nothing is filed until you submit it"); expect(h).toContain("If the page is not found, your account has no access to that repository. Then use the export file.");
    const long = html(createElement(SentText, { s: { ...s, issue_url: null, no_issue: "too_long" } })); expect(long).toContain("too long"); expect(long).not.toContain("<a "); expect(long).toContain("Save the export file and send it by email to notes@example.com.");
    expect(html(createElement(SentText, { s: { ...s, issue_url: null, no_issue: "no_origin" } }))).toMatch(/names no origin repository.*Save the export file and send it by email to notes@example\.com\./);
    // with no address, each form says to ask the person who operates the installation (T-NOTE01-03, DEC-590)
    for (const over of [{}, { issue_url: null, no_issue: "too_long" as const }, { issue_url: null, no_issue: "no_origin" as const }]) {
      const none = html(createElement(SentText, { s: { ...s, ...over, note_address: null } }));
      expect(none).toContain("This installation names no email address for notes, so ask the person who operates it where to send the file."); expect(none).not.toContain("@"); expect(none).toContain("Save the export file</button>");
    }
    expect(exportWords("notes@example.com")).toBe("Save the export file and send it by email to notes@example.com.");
    expect(sendWords({ ok: true, status: 200, data: { status: "unchanged" } })).toContain("sent before"); expect(sendWords({ ok: true, status: 200, data: { status: "sent" } })).toContain("save the export file and send it by email"); expect(sendWords({ ok: true, status: 200, data: { status: "sent", issue_url: "https://code.example.test/x" } })).toContain("open the prefilled issue");
  });
  it("the form has the version of the release of the build, or says where to read it (REQ-NOTE-01)", () => {
    const form = (version: string | null) => html(createElement(NoteForm, { projects: [], modules, readsOutside: false, version }));
    expect(form("2026.12.4")).toContain('value="2026.12.4"'); expect(form("2026.12.4")).toContain("The modules of this installation have the version 2026.12.4.");
    expect(form(null)).toContain('value="unknown"'); expect(form(null)).toContain("installation report");
    const tag = (name: string, type = "tag") => releaseOfBuild({ GITHUB_REF_TYPE: type, GITHUB_REF_NAME: name });
    expect([tag("sdd-v2026.12.4"), tag("sdd-v2026.12.4-candidate.2")]).toEqual(["2026.12.4", "2026.12.4-candidate.2"]);
    expect([tag("sdd-v2026.12.4", "branch"), tag("kit-v2026.12.4"), tag("sdd-v2026.12"), tag("sdd-v2026.12.4 x"), releaseOfBuild({})]).toEqual([null, null, null, null, null]);
    expect(readFileSync("next.config.ts", "utf8")).toContain("CYBEROS_RELEASE: releaseOfBuild(process.env)");
  });
  it("the form says who reads the note, and an empty field stops the write", () => {
    expect(html(createElement(NoteForm, { projects: [{ id: "p1", name: "Example project" }], modules, readsOutside: false, version: null }))).toContain("The current members of this project read the note.");
    expect(html(createElement(NoteForm, { projects: [], modules, readsOutside: false, version: null }))).toContain("You do not see it on this page after you write it.");
    expect(isComplete(fieldsOf(aNote()))).toBe(true); expect(isComplete({ ...fieldsOf(aNote()), evidence: " \n" })).toBe(false);
  });
});

describe("the organization owner whose access ended reads the notes and edits none (REQ-DIST-14, AC-LAD-20; DEC-248)", () => {
  it("each note shows, with the sentence that the acts wait, and no edit control", () => {
    const h = html(createElement(NoteList, { notes: [aNote({ project_id: null, project_name: null })], more: false, modules, maySend: false, waits: true }));
    expect(h).toContain(OWNER_ACCESS_ENDED_WAITS); expect(h).toContain("No project."); expect(h).not.toContain("Edit the note");
    expect(html(createElement(NoteList, { notes: [aNote()], more: false, modules, maySend: false }))).toContain("Edit the note");
  });
});
