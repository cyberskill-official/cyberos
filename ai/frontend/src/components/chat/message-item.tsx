"use client";

import { memo } from "react";

import { RenderGuard } from "@/components/chat/render-guard";
import { Markdown, withoutBrokenLink } from "@/components/markdown/markdown";
import { answerText, type ChatMessage } from "@/lib/transport";

export const MessageItem = memo(function MessageItem({ message, streaming = false }: { message: ChatMessage; streaming?: boolean }) {
  const text = answerText(message);
  if (message.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl bg-muted px-4 py-2 text-sm">{text}</div>
      </div>
    );
  }
  const shown = message.metadata?.stopped ? withoutBrokenLink(text) : text;
  return (
    <div className="min-w-0">
      <RenderGuard text={shown}>
        <Markdown text={shown} streaming={streaming} />
      </RenderGuard>
      {message.metadata?.stopped && <p className="mt-1 text-xs text-muted-foreground">Đã dừng</p>}
    </div>
  );
});
