// The "Save conflict" state (spec §13): both versions shown, reconciliation required, no silent overwrite.
// Resolves nothing by itself: the person chooses which version to continue from.
import type { JSX } from "react";

export type Conflict = { current: { version: number; content: Record<string, unknown> }; yours: { base_version: number; content: Record<string, unknown> } };

export function conflictMessage(conflict: Conflict): string {
  return `Version ${conflict.current.version} was saved while you were editing version ${conflict.yours.base_version}. Both versions are kept; choose which one to continue from.`;
}

export default function ConflictView(props: { conflict: Conflict; onKeepCurrent(): void; onUseMine(): void }): JSX.Element {
  const { conflict, onKeepCurrent, onUseMine } = props;
  return (
    <section aria-labelledby="draft-conflict-message" data-state="save-conflict">
      <p id="draft-conflict-message" role="alert">{conflictMessage(conflict)}</p>
      <div>
        <figure>
          <figcaption>Saved version {conflict.current.version}</figcaption>
          <pre data-version="current">{JSON.stringify(conflict.current.content, null, 2)}</pre>
        </figure>
        <figure>
          <figcaption>Your changes (based on version {conflict.yours.base_version})</figcaption>
          <pre data-version="yours">{JSON.stringify(conflict.yours.content, null, 2)}</pre>
        </figure>
      </div>
      <div>
        <button type="button" data-action="keep-current" onClick={() => onKeepCurrent()}>
          Continue from version {conflict.current.version}
        </button>
        <button type="button" data-action="use-mine" onClick={() => onUseMine()}>
          Continue from my changes
        </button>
      </div>
    </section>
  );
}
