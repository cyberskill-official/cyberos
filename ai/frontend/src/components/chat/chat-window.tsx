"use client";

import { useChat } from "@ai-sdk/react";
import { useMemo, useState } from "react";

import { ChatInput } from "@/components/chat/chat-input";
import { MessageItem } from "@/components/chat/message-item";
import { useSessions } from "@/components/chat/sessions-context";
import { StatusIndicator } from "@/components/chat/status-indicator";
import { useAutoScroll } from "@/hooks/use-auto-scroll";
import { saveEffort, savedEffort, type Effort } from "@/lib/effort";
import { answerText, CyberosChatTransport, type ChatMessage } from "@/lib/transport";

// shown the moment a question is sent, before the API's first status arrives (issue 3.4)
const SENDING = "🔄 Đang tìm kiếm trong kho Spec...";

/** One session: the API streams the answer (issue 3.1) into useChat; the session id is the chat id. */
export function ChatWindow({ sessionId, initialMessages }: { sessionId: string; initialMessages: ChatMessage[] }) {
  const { refresh, handleError } = useSessions();
  const transport = useMemo(() => new CyberosChatTransport(), []);
  const { viewport, content, scrollToBottom } = useAutoScroll();
  const [effort, setEffort] = useState<Effort>(savedEffort);
  const { messages, setMessages, sendMessage, status, stop, error } = useChat<ChatMessage>({
    id: sessionId,
    messages: initialMessages,
    transport,
    throttle: 40, // batch token updates into frames: smooth text, no re-render per token
    onError: handleError,
    onFinish: ({ message, isAbort }) => {
      if (isAbort) {
        setMessages((all) => all.map((m) => (m.id === message.id ? { ...m, metadata: { stopped: true } } : m)));
      }
      void refresh();
    },
  });
  const busy = status === "submitted" || status === "streaming";
  const last = messages.at(-1);
  const waiting = busy && (last?.role !== "assistant" || !answerText(last));
  const status_ = last?.role === "assistant" ? last.parts.findLast((p) => p.type === "data-status")?.data.message : undefined;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div ref={viewport} className="min-h-0 flex-1 overflow-y-auto">
        <div ref={content} className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-6">
          {messages.length === 0 && (
            <div className="mt-24 text-center text-muted-foreground">
              <p className="text-lg font-medium text-foreground">Hỏi đáp tài liệu đặc tả (SDD)</p>
              <p className="mt-1 text-sm">Hỏi về luồng nghiệp vụ, API, bảng dữ liệu; câu trả lời dẫn nguồn spec.</p>
            </div>
          )}
          {messages.map((m, i) => (
            <MessageItem key={m.id} message={m} streaming={busy && i === messages.length - 1} />
          ))}
          {waiting && <StatusIndicator message={status_ ?? SENDING} />}
          {error && !busy && (
            <p role="alert" className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">
              Không nhận được câu trả lời: {error.message}
            </p>
          )}
        </div>
      </div>
      <div className="mx-auto w-full max-w-3xl px-4 pb-4">
        <ChatInput
          busy={busy}
          onStop={stop}
          effort={effort}
          onEffortChange={(value) => {
            setEffort(value);
            saveEffort(value);
          }}
          onSend={(text) => {
            scrollToBottom();
            void sendMessage({ text }, { body: { effort } });
          }}
        />
        <p className="mt-1.5 hidden text-center text-xs text-muted-foreground md:block">
          Enter để gửi · Shift+Enter xuống dòng
        </p>
      </div>
    </div>
  );
}
