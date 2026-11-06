// gen-draft-v1: the "Save conflict" state (spec §13): both versions shown, reconciliation required, no silent overwrite.
import { createElement as h } from "react";
import type { JSX } from "react";

export type Conflict = {
  current: { version: number; content: Record<string, unknown> };
  yours: { base_version: number; content: Record<string, unknown> };
};

export const CONFLICT_MESSAGE =
  "This draft was saved by someone else while you were editing. Both versions are kept; choose which one to continue from.";

function show(content: Record<string, unknown>): string {
  return JSON.stringify(content, null, 2);
}

export default function ConflictView(props: {
  conflict: Conflict;
  onKeepCurrent(): void;
  onUseMine(): void;
}): JSX.Element {
  const { conflict, onKeepCurrent, onUseMine } = props;
  return h(
    "section",
    { "aria-labelledby": "conflict-message", "data-state": "save-conflict" },
    h("p", { id: "conflict-message", role: "alert" }, CONFLICT_MESSAGE),
    h(
      "div",
      { "data-version": "current" },
      h("h3", null, `Saved version (version ${conflict.current.version})`),
      h("pre", null, show(conflict.current.content)),
    ),
    h(
      "div",
      { "data-version": "yours" },
      h("h3", null, `Your version (based on version ${conflict.yours.base_version})`),
      h("pre", null, show(conflict.yours.content)),
    ),
    h(
      "div",
      null,
      h("button", { type: "button", "data-action": "keep-current", onClick: () => onKeepCurrent() }, "Keep saved version"),
      h("button", { type: "button", "data-action": "use-mine", onClick: () => onUseMine() }, "Continue from my version"),
    ),
  );
}
