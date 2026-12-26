import { DB_PASSWORD, SECRET_NAMES, values } from "./_world";

/** The names of the configured secrets that `text` holds: `expect(secretsIn(text)).toEqual([])`. A failure message then shows a
 *  name and never the value or the text, because a test report is stored as evidence (pr369-review-lows, #371 L1).
 *  `more`: further secrets of the test, by name. */
export function secretsIn(text: string, more: Record<string, string> = {}): string[] {
  const all = { ...Object.fromEntries(SECRET_NAMES.map((n) => [n, values()[n]])), "database password": DB_PASSWORD, ...more };
  return Object.entries(all).filter(([, v]) => text.includes(v)).map(([n]) => n);
}
