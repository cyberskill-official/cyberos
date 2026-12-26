// The download of the complete project archive (T-ENT01-07; REQ-EXP-02 to REQ-EXP-05, AC-23; DEC-612). The archive can be larger than one
// answer of the application, so the browser reads it in pages, gets each attached file by its own short link, checks each file
// against its SHA-256, and writes one zip. When one part does not arrive, no file is saved: an archive that lacks a part in
// silence must not exist (REQ-EXP-03).
import { api, type ApiResult } from "@/ui/api";
import { noAnswer, readAnswer } from "@/ui/outcomes";
import { saveZip, zip, type ZipEntry } from "@/ui/zip";
import type { ExportManifest } from "@/ui/ExportSummary";

/** What the screens say before the export. docs/guide/approver.md and docs/guide/org-admin.md say the same: change all together. */
export const ARCHIVE_HAS = "The archive has all the records of the project, for example the packages, the revisions, the deliveries, the evidence, the reviews, the findings, the decisions, the conversations, the members and the history. It also has the content of the attached files.";
export const ARCHIVE_LACKS = "It does not have uploads that no record uses, AI keys and other secrets, the settings of the organization, or improvement notes. Its manifest lists each part that it does not have, with the reason.";
export const ARCHIVE_PERSONS = "The file holds the names and the work emails of the people in its records.";

export type ArchivePage = { status: "exported"; export_id: string; manifest_sha256: string; parts: Array<{ path: string; text: string }>; next: number | null };
export type SavedArchive = { ok: true; id: string; manifest: ExportManifest } | { ok: false; refused: ApiResult } | { ok: false; lost: string };

/** Tries a read again two times when no full answer came, or when the service failed (noAnswer). A refusal is final. */
async function tryRead<T extends { ok: boolean; status: number; data?: unknown }>(read: () => Promise<T>): Promise<T> {
  let r = await read();
  for (let n = 0; n < 2 && noAnswer(r); n++) r = await read();
  return r;
}
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
async function readBytes(url: string): Promise<{ ok: boolean; status: number; data: Uint8Array | null }> {
  try {
    const r = await fetch(url, { method: "GET", cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer" });
    return { ok: r.ok, status: r.status, data: r.ok ? new Uint8Array(await r.arrayBuffer()) : null };
  } catch { return { ok: false, status: 0, data: null }; }
}

const nextPage = async (exportId: string, from: number) => readAnswer(await api(`/api/v1/exports?exportId=${exportId}&from=${from}`));
/** The text of each file, from the pages of the archive that starts with `first`; or the refusal of a page. */
export async function readPages(first: ArchivePage, read: (exportId: string, from: number) => Promise<ApiResult> = nextPage): Promise<Map<string, string> | ApiResult> {
  const texts = new Map<string, string>(); let page = first;
  for (;;) {
    for (const p of page.parts) texts.set(p.path, (texts.get(p.path) ?? "") + p.text);
    if (page.next === null) return texts;
    const from = page.next, r = await tryRead(() => read(first.export_id, from));
    if (!r.ok) return r;
    page = r.data as ArchivePage;
  }
}

/** Reads the rest of the archive that `first` starts, and saves it as one zip file. */
// shortcut: the browser holds the whole archive in memory, so it is at most about 2 GB; upgrade when a project comes near that (write to a file stream)
export async function saveArchive(first: ArchivePage, projectId: string): Promise<SavedArchive> {
  const texts = await readPages(first);
  if (!(texts instanceof Map)) return { ok: false, refused: texts };
  try {
    const manifest = JSON.parse(texts.get("manifest.json") ?? "") as ExportManifest;
    const entries: ZipEntry[] = [...texts].map(([path, data]) => ({ path, data }));
    for (const a of manifest.attachments.filter((x) => x.present)) {
      // each try asks for a new link, because a link is valid for 60 seconds only
      let refused: ApiResult | null = null;
      const got = await tryRead(async () => {
        const link = readAnswer(await api(`/api/v1/objects/${a.sha256}/access`, { projectId }));   // it changes nothing, so it has no request id
        refused = link.ok ? null : link;
        return link.ok ? readBytes(link.data.url as string) : { ...link, data: null };
      });
      if (refused) return { ok: false, refused };
      if (!got.data) return { ok: false, lost: `The content of the attached file ${a.sha256.slice(0, 12)} did not arrive.` };
      if (hex(await crypto.subtle.digest("SHA-256", got.data as Uint8Array<ArrayBuffer>)) !== a.sha256)
        return { ok: false, lost: `The content of the attached file ${a.sha256.slice(0, 12)} does not match its fingerprint.` };
      entries.push({ path: `objects/${a.sha256}`, data: got.data });
    }
    saveZip(`project-archive-${first.export_id}`, zip(entries));
    return { ok: true, id: first.export_id, manifest };
  } catch { return { ok: false, lost: "The browser could not write the file. The archive can be too large for this browser." }; }
}
/** The words after an export that made no file. The export itself is recorded, so the person must know that they have no copy. */
export const notSaved = (what: string) => `${what} No file was saved. Press the button again to make a new export.`;
