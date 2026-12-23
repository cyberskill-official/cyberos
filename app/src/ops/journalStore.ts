// The journal job's store over supabase-js with the service-role client (T-PLAN02-08; migration 0090). Reads are paged, since
// the Data API caps a response at its max-rows (1000 by default) and a short page must not read as the end of the table; any
// API error is thrown, never taken for an empty table.
import type { SupabaseClient } from "@supabase/supabase-js";
import { KEY_COLUMNS, type DecisionRow, type JournalEntry, type JournalStore } from "./journal";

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
  /** The columns as one row shows them; none when the table is empty. */
  const columns = async (): Promise<string[]> => {
    const { data, error } = await db.from("decisions").select("*").limit(1);
    if (error) throw new Error(`journal store: ${error.message}`);
    return Object.keys((data ?? [])[0] ?? {});
  };
  return {
    decisionColumns: columns,
    decisions: async () => {
      // the whole row (each entry is verified under its format's columns); ordered by the key columns present, so a gone key
      // column is reported by the job (KEY_COLUMNS), not as an API error
      const cols = await columns();
      if (!cols.length) return [];
      const keys = KEY_COLUMNS.filter((k) => cols.includes(k));
      return all<DecisionRow>((a, z) => keys.reduce((q, k) => q.order(k), db.from("decisions").select("*")).range(a, z));
    },
    entries: () => all<JournalEntry>((a, z) => db.from("journal").select("seq, decision_id, format, row_sha256, prev_sha256, chain_sha256, incident_ref, from_seq, recorded_at").order("seq").range(a, z)),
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
