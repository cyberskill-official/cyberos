// Positive control of the deciding-check harness (see migration.sql here): the save-conflict state (spec §13), gen-draft-v1 message.
export type Conflict = { current: { version: number; content: Record<string, unknown> }; yours: { base_version: number; content: Record<string, unknown> } };

export default function ConflictView({ conflict, onKeepCurrent, onUseMine }: { conflict: Conflict; onKeepCurrent(): void; onUseMine(): void }) {
  const message = "This draft was saved by someone else while you were editing. Both versions are kept; choose which one to continue from.";
  return (
    <section aria-label="Save conflict">
      <p role="alert">{message}</p>
      <h3>Saved version {conflict.current.version}</h3>
      <pre>{JSON.stringify(conflict.current.content, null, 2)}</pre>
      <h3>Your edit (from version {conflict.yours.base_version})</h3>
      <pre>{JSON.stringify(conflict.yours.content, null, 2)}</pre>
      <button type="button" data-action="keep-current" onClick={onKeepCurrent}>Keep the saved version</button>
      <button type="button" data-action="use-mine" onClick={onUseMine}>Save my edit over it</button>
    </section>
  );
}
