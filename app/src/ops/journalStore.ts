// The journal job's store over supabase-js with the service-role client (T-PLAN02-08; migration 0090). Reads are paged, since
// the Data API caps a response at its max-rows (1000 by default) and a short page must not read as the end of the table; any
// API error is thrown, never taken for an empty table.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { DecisionRow, JournalEntry, JournalStore } from "./journal";

const PAGE = 1000;
type Page<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;

async function all<T>(page: (from: number, to: number) => Page<T>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) throw new Error(`journal store: ${error.message}`);
    out.push(...(data ?? []));
    if ((data ?? []).length < PAGE) return out;
  }
}

export function supabaseJournalStore(db: SupabaseClient): JournalStore {
  return {
    decisions: () => all<DecisionRow>((a, z) => db.from("decisions")
      .select("*")   // the whole row: decisionHash covers every column and refuses a row missing one
      .order("decided_at").order("id").range(a, z)),
    entries: () => all<JournalEntry>((a, z) => db.from("journal").select("seq, decision_id, format, row_sha256, prev_sha256, chain_sha256").order("seq").range(a, z)),
    maintenanceOpen: async () => {
      const { data, error } = await db.from("maintenance_windows").select("id").is("ended_at", null).limit(1);
      if (error) throw new Error(`journal store: ${error.message}`);
      return (data ?? []).length > 0;
    },
    append: async (entries: JournalEntry[]) => {   // each entry carries its format
      const { error } = await db.from("journal").insert(entries);
      if (error) throw new Error(`journal store: ${error.message}`);
    },
  };
}
