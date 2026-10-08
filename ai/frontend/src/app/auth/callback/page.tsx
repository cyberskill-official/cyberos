"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { supabaseClient } from "@/lib/auth";

/** Google sign-in returns here: the Supabase client exchanges the code in the URL for a session (PKCE). */
export default function AuthCallback() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  const client = supabaseClient();

  useEffect(() => {
    if (!client) return;
    const code = new URL(window.location.href).searchParams.get("code");
    (code ? client.auth.exchangeCodeForSession(code) : client.auth.getSession()).then(({ error }) =>
      error ? setError(error.message) : router.replace("/"),
    );
  }, [client, router]);

  const message = client ? (error ?? "Đang đăng nhập…") : "Chưa cấu hình Supabase";
  return <p className="p-6 text-sm text-muted-foreground">{message}</p>;
}
