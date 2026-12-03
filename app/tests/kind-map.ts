// A shared guard for the readers lists (review round 3, L1): a function that names a table only as one key of its literal map of
// record kinds to plain words (god_kind_names, 0148: `"module_switches": "module switches",`) names the kind and does not read the
// table. It is exempt from a "no other function reads this table" guard only when every mention of the table's name in its body is
// such a key, each on a line of its own; any other mention (a from, a join, dynamic SQL, a second mention on the key's line) and it
// is a reader. A body that reads any table at all (`execute`, `from` or `join` anywhere in it) is never exempt (review round 4, L3):
// dynamic SQL can name the table without spelling it, so only a body that reads nothing is a plain map.

/** Whether every mention of `table` in `fnBody` is a line-exact key of a literal map (`"<table>": "<words>",`), with at least one. */
export function onlyAsKindMapKey(fnBody: string, table: string): boolean {
  if (!/^[a-z_][a-z0-9_]*$/.test(table)) throw new Error(`not a table name: ${table}`);
  if (/\bexecute\b|\bfrom\b|\bjoin\b/i.test(fnBody)) return false;
  const word = new RegExp(`\\b${table}\\b`, "g");
  const total = (fnBody.match(word) ?? []).length;
  if (total === 0) return false;
  const keys = [...fnBody.matchAll(new RegExp(`^[ \\t]*"${table}": "[^"\\n]*",?[ \\t]*$`, "gm"))]
    .filter((m) => (m[0].match(word) ?? []).length === 1).length;
  return keys === total;
}
