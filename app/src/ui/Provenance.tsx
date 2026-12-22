// The line a loaded record shows (AC-19, REQ-SRC-07 (5); 0098 bootstrap_provenance_of): where in the records it came from, who did
// it and when, and who loaded it. Nothing for a record made in the GUI, or for a reader who is not a member.
import { loadView } from "@/ui/load";
import { when } from "@/ui/ItemList";

export type Prov = { source_ref: string; original_actor: string; original_at: string; loaded_by: string; loaded_at: string } | null;

export async function loadProvenance(projectId: string, table: string, rowId: string): Promise<Prov> {
  const l = await loadView<Prov>("bootstrap_provenance_of", { p_project: projectId, p_table: table, p_row: rowId });
  return "data" in l ? l.data : null;
}

/** The provenance of many records in one read (pr427-provenance-rest; 0226 bootstrap_provenances_of): a map from row id to its
 *  line. A row without provenance, or a reader who is not a member, gives no entry. */
export async function loadProvenances(projectId: string, rows: ReadonlyArray<readonly [table: string, id: string]>): Promise<Map<string, Prov>> {
  if (rows.length === 0) return new Map();
  const l = await loadView<Record<string, NonNullable<Prov>>>("bootstrap_provenances_of", { p_project: projectId, p_rows: rows.map(([table, id]) => ({ table, id })) });
  return new Map("data" in l && l.data ? Object.entries(l.data) : []);
}

export const Provenance = ({ p }: { p: Prov }) => p
  ? <p><small>Loaded from the records: {p.source_ref} by {p.original_actor} at {when(p.original_at)}; loaded {when(p.loaded_at)} by {p.loaded_by}.</small></p>
  : null;
