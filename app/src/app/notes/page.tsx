import { frameData, loadView } from "@/ui/load";
import { ownerAccessEnded } from "@/ui/ownerAccessEnded";
import { Gate, Panel, Shell } from "@/ui/Shell";
import { offScreen } from "@/ui/ModuleOff";
import { notesInstallation } from "@/domain/notes";
import { noteModules, type NotesView } from "@/domain/noteText";
import { NoteForm, NoteList } from "./NoteForms";
export const dynamic = "force-dynamic";

// The module-improvement notes (spec REQ-NOTE-01 to REQ-NOTE-04, AC-NOTE-01; T-NOTE01-01): the core's screen where a person writes a
// note about a module, reads the notes that he may read, sees the preview of the exact text and sends it. The page reads the server
// each time it opens (notes_view), so it shows the state as it is now.
export default async function NotesPage({ searchParams }: { searchParams?: Promise<{ before?: string | string[] }> }) {
  const moduleOff = await offScreen("/notes"); if (moduleOff) return moduleOff;   // the module gate; the core's screen is never off
  const b = (await searchParams)?.before; const before = typeof b === "string" && b !== "" ? b : null;   // the notes older than this one
  const v = await loadView<NotesView>("notes_view", { p_project: null, p_before: before });
  if (v.actorId === null) return <Gate state="signed-out" />;
  if ("error" in v) return <Gate state={v.error} />;
  const frame = await frameData(); const { release_version, send_stopped } = notesInstallation();
  return (
    <Shell frame={{ ...frame, here: "/notes" }}>
      <h1>Module-improvement notes</h1>
      <p data-purpose>A note says what to improve in a CyberOS module. It stays in this installation until a person sends it. Before a
        send, you see the exact text that leaves. The installation sends nothing by itself: you open the issue in your own browser, or
        you save the text as a file and send it by email.</p>
      {v.data.may_write ? <Panel title="Write a note">
        <NoteForm projects={v.data.projects} modules={noteModules()} readsOutside={v.data.reads_outside} version={release_version} />
      </Panel> : null}
      <Panel title="Notes">
        <NoteList key={before ?? ""} notes={v.data.notes} more={v.data.more} older={before !== null} modules={noteModules()} maySend={v.data.may_send} sendStopped={send_stopped} waits={ownerAccessEnded(frame)} />
      </Panel>
    </Shell>
  );
}
