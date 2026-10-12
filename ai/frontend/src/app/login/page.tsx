"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

import { Button } from "@/components/ui/button";
import { signInDev, signInWithGoogle } from "@/lib/auth";
import { DEV_LOGIN, SUPABASE_URL } from "@/lib/config";
import { pathOnThisSite } from "@/lib/redirect";

function Login() {
  const router = useRouter();
  const next = useSearchParams().get("next");
  const [error, setError] = useState<string | null>(null);

  const run = async (signIn: () => Promise<void>, redirect: boolean) => {
    setError(null);
    try {
      await signIn();
      if (redirect) router.replace(pathOnThisSite(next));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div className="flex h-dvh items-center justify-center p-4">
      <div className="w-full max-w-sm space-y-4 rounded-xl border p-6 shadow-sm">
        <div>
          <h1 className="text-lg font-semibold">CyberOS AI</h1>
          <p className="text-sm text-muted-foreground">Đăng nhập để hỏi đáp tài liệu đặc tả.</p>
        </div>
        {SUPABASE_URL && (
          <Button className="w-full" onClick={() => run(signInWithGoogle, false)}>
            Đăng nhập với Google
          </Button>
        )}
        {DEV_LOGIN && (
          <Button className="w-full" variant="outline" onClick={() => run(signInDev, true)}>
            Đăng nhập dev (local)
          </Button>
        )}
        {!SUPABASE_URL && !DEV_LOGIN && (
          <p className="text-sm text-destructive">Chưa cấu hình đăng nhập: xem ai/frontend/.env.example.</p>
        )}
        {error && <p className="text-sm text-destructive">{error}</p>}
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <Login />
    </Suspense>
  );
}
