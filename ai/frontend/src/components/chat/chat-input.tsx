"use client";

import { ArrowUp, Square } from "lucide-react";
import { useRef, useState, type KeyboardEvent } from "react";

import { Button } from "@/components/ui/button";

const MAX_QUESTION_LENGTH = 4000; // the API's limit (ChatRequest.message)
const MAX_HEIGHT_PX = 200;

/** Enter sends, Shift+Enter breaks the line, the box grows with its text; while an answer streams, Stop replaces Send.
 * Enter while an input method is composing (Vietnamese Telex/VNI) only confirms the word. */
export function ChatInput({ busy, onSend, onStop }: { busy: boolean; onSend: (text: string) => void; onStop: () => void }) {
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
    <div className="flex items-end gap-2 rounded-2xl border bg-background p-2 shadow-sm focus-within:ring-2 focus-within:ring-ring/40">
      <textarea
        ref={box}
        rows={1}
        value={text}
        aria-label="Câu hỏi"
        maxLength={MAX_QUESTION_LENGTH}
        placeholder="Hỏi về nghiệp vụ, API hay bảng dữ liệu…"
        className="max-h-[200px] min-h-10 flex-1 resize-none bg-transparent px-2 py-2 text-sm outline-none placeholder:text-muted-foreground"
        onChange={(e) => {
          setText(e.target.value);
          resize();
        }}
        onKeyDown={onKeyDown}
      />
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
  );
}
