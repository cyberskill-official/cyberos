// Server-side Supabase clients (architecture §1): the user's session for member-scoped reads under RLS;
// the service role only inside the domain transition layer. The service role never reaches the browser.
import { createServerClient } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

export async function sessionClient(): Promise<SupabaseClient> {
  const store = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: { getAll: () => store.getAll(), setAll: () => { /* read-only in route handlers */ } },
  });
}

export function transitionClient(): SupabaseClient {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Session client that may write auth cookies — only for the auth routes (sign-in, callback, sign-out). */
export async function authClient(): Promise<SupabaseClient> {
  const store = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: { getAll: () => store.getAll(), setAll: (cs: Array<{ name: string; value: string; options?: Record<string, unknown> }>) => cs.forEach((c) => store.set(c.name, c.value, c.options)) },
  });
}

/** Identity of the caller from the session cookie, or null. Admission is checked inside transitions, not here. */
export async function currentUserId(): Promise<string | null> {
  const { data } = await (await sessionClient()).auth.getUser();
  return data.user?.id ?? null;
}
