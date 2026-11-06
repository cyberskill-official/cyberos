// The "Save conflict" state (spec §13): both versions shown, reconciliation required, no silent overwrite.
import * as React from "react";

export type Conflict = {
  current: { version: number; content: Record<string, unknown> };
  yours: { base_version: number; content: Record<string, unknown> };
};

export const CONFLICT_MESSAGE =
  "This draft was saved by someone else while you were editing. Both versions are kept; choose which one to continue from.";

export default function ConflictView(props: {
  conflict: Conflict;
  onKeepCurrent(): void;
  onUseMine(): void;
}): React.JSX.Element {
  const { conflict, onKeepCurrent, onUseMine } = props;
  return (
    <section role="alert" aria-labelledby="draft-conflict-message" data-state="save-conflict">
      <p id="draft-conflict-message">{CONFLICT_MESSAGE}</p>
      <div>
        <figure data-version="current">
          <figcaption>Saved version {conflict.current.version}</figcaption>
          <pre>{JSON.stringify(conflict.current.content, null, 2)}</pre>
        </figure>
        <figure data-version="yours">
          <figcaption>Your version (edited from version {conflict.yours.base_version})</figcaption>
          <pre>{JSON.stringify(conflict.yours.content, null, 2)}</pre>
        </figure>
      </div>
      <div>
        <button type="button" data-action="keep-current" onClick={() => onKeepCurrent()}>
          Keep saved version
        </button>
        <button type="button" data-action="use-mine" onClick={() => onUseMine()}>
          Use my version
        </button>
      </div>
    </section>
  );
}
