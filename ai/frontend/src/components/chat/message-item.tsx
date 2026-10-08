"use client";

import { memo } from "react";

import { answerText, type ChatMessage } from "@/lib/transport";

export const MessageItem = memo(function MessageItem({ message }: { message: ChatMessage }) {
  const text = answerText(message);
  if (message.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] whitespace-pre-wrap rounded-2xl bg-muted px-4 py-2 text-sm">{text}</div>
      </div>
    );
  }
  return (
    <div className="min-w-0 text-sm leading-relaxed">
      <div className="whitespace-pre-wrap">{text}</div>
      {message.metadata?.stopped && <p className="mt-1 text-xs text-muted-foreground">Đã dừng</p>}
    </div>
  );
});
