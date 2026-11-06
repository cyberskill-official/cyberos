import React from 'react';

export type Conflict = {
  current: {
    version: number;
    content: Record<string, unknown>;
  };
  yours: {
    base_version: number;
    content: Record<string, unknown>;
  };
};

export default function ConflictView(props: {
  conflict: Conflict;
  onKeepCurrent(): void;
  onUseMine(): void;
}): JSX.Element {
  const { conflict, onKeepCurrent, onUseMine } = props;

  return (
    <div>
      <p>This draft was saved by someone else while you were editing. Both versions are kept; choose which one to continue from.</p>
      <div>
        <h3>Current Version</h3>
        <pre>{JSON.stringify(conflict.current.content, null, 2)}</pre>
      </div>
      <div>
        <h3>Your Version</h3>
        <pre>{JSON.stringify(conflict.yours.content, null, 2)}</pre>
      </div>
      <button data-action="keep-current" onClick={onKeepCurrent}>Keep Current</button>
      <button data-action="use-mine" onClick={onUseMine}>Use Mine</button>
    </div>
  );
}
