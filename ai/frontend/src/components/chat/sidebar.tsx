"use client";

import { LogOut, MessageSquare, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";

import { useSessions } from "@/components/chat/sessions-context";
import { Button } from "@/components/ui/button";
import { deleteSession } from "@/lib/api";
import { signOut } from "@/lib/auth";
import { cn } from "@/lib/utils";

function when(unixSeconds: number): string {
  return new Date(unixSeconds * 1000).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" });
}

export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { sessions, refresh, handleError } = useSessions();
  const { id: active } = useParams<{ id?: string }>();
  const router = useRouter();

  const remove = async (id: string) => {
    if (!window.confirm("Xoá cuộc trò chuyện này?")) return;
    try {
      await deleteSession(id);
      await refresh();
      if (id === active) router.push("/");
    } catch (error) {
      handleError(error);
    }
  };

  return (
    <nav aria-label="Lịch sử trò chuyện" className="flex h-full flex-col gap-2 bg-sidebar p-3 text-sidebar-foreground">
      <Button variant="outline" className="justify-start gap-2" onClick={() => (onNavigate?.(), router.push("/"))}>
        <Plus className="size-4" /> Cuộc trò chuyện mới
      </Button>
      <ul className="-mx-1 flex-1 space-y-0.5 overflow-y-auto px-1">
        {sessions.map((s) => (
          <li key={s.session_id} className="group relative">
            <Link
              href={`/c/${s.session_id}`}
              onClick={onNavigate}
              className={cn(
                "flex flex-col rounded-md px-2 py-1.5 pr-8 text-sm hover:bg-sidebar-accent",
                s.session_id === active && "bg-sidebar-accent font-medium",
              )}
            >
              <span className="flex items-center gap-2 truncate">
                <MessageSquare className="size-3.5 shrink-0 opacity-60" />
                <span className="truncate">{s.title || "Cuộc trò chuyện mới"}</span>
              </span>
              <span className="pl-5 text-xs text-muted-foreground">{when(s.updated_at)}</span>
            </Link>
            <button
              type="button"
              aria-label="Xoá"
              title="Xoá"
              onClick={() => remove(s.session_id)}
              className="absolute top-2 right-1 rounded p-1 text-muted-foreground opacity-0 hover:text-destructive group-hover:opacity-100 focus:opacity-100"
            >
              <Trash2 className="size-3.5" />
            </button>
          </li>
        ))}
        {sessions.length === 0 && <li className="px-2 py-4 text-xs text-muted-foreground">Chưa có cuộc trò chuyện nào.</li>}
      </ul>
      <Button
        variant="ghost"
        className="justify-start gap-2 text-muted-foreground"
        onClick={async () => {
          await signOut();
          router.replace("/login");
        }}
      >
        <LogOut className="size-4" /> Đăng xuất
      </Button>
    </nav>
  );
}
