"use client";

import { ArrowUp, Square } from "lucide-react";
import { useRef, useState, type KeyboardEvent } from "react";

import { Button } from "@/components/ui/button";
import { EFFORTS, type Effort } from "@/lib/effort";

const MAX_HEIGHT_PX = 200;

type Props = {
  busy: boolean;
  onSend: (text: string) => void;
  onStop: () => void;
  effort?: Effort;
  onEffortChange?: (effort: Effort) => void;
};

/** Enter sends, Shift+Enter breaks the line, the box grows with its text; while an answer streams, Stop replaces Send.
 * Enter while an input method is composing (Vietnamese Telex/VNI) only confirms the word. Below the text, the effort
 * of the next answer (Nhanh / Kỹ / Rất kỹ). */
export function ChatInput({ busy, onSend, onStop, effort = "low", onEffortChange }: Props) {
  const [text, setText] = useState("");
  const box = useRef<HTMLTextAreaElement>(null);

  const resize = () => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, MAX_HEIGHT_PX)}px`;
  };

  const send = () => {
    if (busy || !text.trim()) return;
    onSend(text.trim());
    setText("");
    requestAnimationFrame(resize);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send();
    }
  };

  return (
    <div className="flex flex-col gap-1 rounded-2xl border bg-background p-2 shadow-sm focus-within:ring-2 focus-within:ring-ring/40">
      <textarea
        ref={box}
        rows={1}
        value={text}
        aria-label="Câu hỏi"
        placeholder="Hỏi về nghiệp vụ, API hay bảng dữ liệu…"
        className="max-h-[200px] min-h-10 w-full resize-none bg-transparent px-2 py-2 text-sm outline-none placeholder:text-muted-foreground"
        onChange={(e) => {
          setText(e.target.value);
          resize();
        }}
        onKeyDown={onKeyDown}
      />
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <select
            aria-label="Mức độ"
            aria-describedby="effort-hint"
            value={effort}
            disabled={busy || !onEffortChange}
            onChange={(e) => onEffortChange?.(e.target.value as Effort)}
            className="h-8 shrink-0 rounded-full border bg-muted/40 px-2.5 text-xs text-foreground outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-60"
          >
            {EFFORTS.map((e) => (
              <option key={e.value} value={e.value}>
                {e.label}
              </option>
            ))}
          </select>
          <span id="effort-hint" className="truncate text-xs text-muted-foreground">
            {EFFORTS.find((e) => e.value === effort)?.hint}
          </span>
        </div>
      {busy ? (
        <Button type="button" size="icon" variant="secondary" aria-label="Dừng" title="Dừng" onClick={onStop}>
          <Square className="size-4 fill-current" />
        </Button>
      ) : (
        <Button type="button" size="icon" aria-label="Gửi" title="Gửi" disabled={!text.trim()} onClick={send}>
          <ArrowUp className="size-4" />
        </Button>
      )}
      </div>
    </div>
  );
}
