// "Save conflict" UI state (spec §13): both versions shown, reconciliation required, no silent overwrite. gen-draft-v2.
import * as React from "react";

export type Conflict = {
  current: { version: number; content: Record<string, unknown> };
  yours: { base_version: number; content: Record<string, unknown> };
};

export function conflictMessage(conflict: Conflict): string {
  return `Version ${conflict.current.version} was saved while you were editing version ${conflict.yours.base_version}. Both versions are kept; choose which one to continue from.`;
}

export default function ConflictView(props: {
  conflict: Conflict;
  onKeepCurrent(): void;
  onUseMine(): void;
}): React.JSX.Element {
  const { conflict, onKeepCurrent, onUseMine } = props;
  return (
    <section role="alert" aria-label="Save conflict" data-state="save-conflict">
      <p data-role="conflict-message">{conflictMessage(conflict)}</p>
      <div>
        <article data-version="current">
          <h3>Saved version {conflict.current.version}</h3>
          <pre>{JSON.stringify(conflict.current.content, null, 2)}</pre>
        </article>
        <article data-version="yours">
          <h3>Your edits (based on version {conflict.yours.base_version})</h3>
          <pre>{JSON.stringify(conflict.yours.content, null, 2)}</pre>
        </article>
      </div>
      <div>
        <button type="button" data-action="keep-current" onClick={() => onKeepCurrent()}>
          Keep version {conflict.current.version}
        </button>
        <button type="button" data-action="use-mine" onClick={() => onUseMine()}>
          Continue from my edits
        </button>
      </div>
    </section>
  );
}
