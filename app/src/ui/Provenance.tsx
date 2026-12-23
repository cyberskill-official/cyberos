// The line a loaded record shows (AC-19, REQ-SRC-07 (5); 0098 bootstrap_provenance_of): where in the records it came from, who did
// it and when, and who loaded it. Nothing for a record made in the GUI, or for a reader who is not a member.
import { loadView } from "@/ui/load";
import { when } from "@/ui/ItemList";

export type Prov = { source_ref: string; original_actor: string; original_at: string; loaded_by: string; loaded_at: string } | null;

export async function loadProvenance(projectId: string, table: string, rowId: string): Promise<Prov> {
  const l = await loadView<Prov>("bootstrap_provenance_of", { p_project: projectId, p_table: table, p_row: rowId });
  return "data" in l ? l.data : null;
}

/** The most rows that one read of bootstrap_provenances_of takes (0226: it refuses more with sdd:input_shape). */
export const PROVENANCE_PART = 500;

/** The provenance of many records (pr427-provenance-rest; 0226 bootstrap_provenances_of): a map from row id to its line. A row
 *  without provenance, or a reader who is not a member, gives no entry. The rows go in parts of PROVENANCE_PART, one read each.
 *  The maps are then joined. So a page with more rows still shows every line (review 1b L-1). */
export async function loadProvenances(projectId: string, rows: ReadonlyArray<readonly [table: string, id: string]>): Promise<Map<string, Prov>> {
  const parts: Array<ReadonlyArray<readonly [string, string]>> = [];
  for (let i = 0; i < rows.length; i += PROVENANCE_PART) parts.push(rows.slice(i, i + PROVENANCE_PART));
  const maps = await Promise.all(parts.map(async (part) => {
    const l = await loadView<Record<string, NonNullable<Prov>>>("bootstrap_provenances_of", { p_project: projectId, p_rows: part.map(([table, id]) => ({ table, id })) });
    return "data" in l && l.data ? Object.entries(l.data) : [];
  }));
  return new Map(maps.flat());
}

export const Provenance = ({ p }: { p: Prov }) => p
  ? <p><small>Loaded from the records: {p.source_ref} by {p.original_actor} at {when(p.original_at)}; loaded {when(p.loaded_at)} by {p.loaded_by}.</small></p>
  : null;
