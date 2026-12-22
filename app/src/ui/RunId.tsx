// A run's identifier, folded (review R-1 of N2): the sentence names a run by its number and name, but a blocker of the database
// names it by its full id, so each run entry keeps the id in a detail. Shared by server pages and client forms (no directive).
export const RunId = ({ id }: { id: string }) => <details className="app-inline-block"><summary>run id</summary><code>{id}</code></details>;
