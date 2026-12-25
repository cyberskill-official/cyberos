// The secret scan of a note's preview (T-NOTE01-01; spec REQ-NOTE-02, R-60; plan section 26). It applies the rules that the kit's
// scan uses (gitleaks and .github/gitleaks.toml) to a text in the server's memory. app/scripts/gitleaks-rules.mjs exports the rules
// into noteSecretRules.json; no gitleaks program and no request is necessary. Security-sensitive: a rule that this file does not
// apply lets a secret leave, so tests/ui/note_preview.test.ts holds the file to its source and to samples of what gitleaks finds.
//
// The steps are those of gitleaks 8.30.1 for a text without a path:
// - a rule applies only when the text holds one of its keywords, in any case;
// - the secret is the rule's group, or the first group that is not empty, or the whole match;
// - a secret with a low entropy, or one that an allow-list names, is no finding;
// - the text is then decoded (percent signs, \u escapes, hexadecimal, base64) and read again, at most DECODE_DEPTH times.
// One step is added. Before each read, a carriage return becomes a line feed, and a carriage return with its line feed becomes one line
// feed. A decoded part can hold a carriage return. The exported rules take only a line feed as the end of a line, so without this step
// the text of two lines would read as one line.
// No comment in the text turns a rule off (gitleaks's `gitleaks:allow` is not read here), as in the kit's scan.
import RULES from "./noteSecretRules.json";
import { withoutUnseen } from "./noteText";

type Allow = { regexes?: string[]; stopwords?: string[] };
type Rule = { id: string; regex: string; keywords: string[]; entropy?: number; secretGroup?: number; allow?: Allow[] };
/** A finding: the first and the last line that hold it (counted from 1) and the rule. The secret is never in it. */
export type SecretFlag = { from: number; to: number; rule: string };

const DECODE_DEPTH = 5;   // gitleaks's --max-decode-depth, whose default the kit's scan uses

type Compiled = { id: string; find: RegExp; keywords: string[]; entropy: number; secretGroup: number; allow: { regexes: RegExp[]; stopwords: string[] }[] };
const allowOf = (a: Allow) => ({ regexes: (a.regexes ?? []).map((r) => new RegExp(r)), stopwords: a.stopwords ?? [] });
let compiled: Compiled[] | null = null;   // built on the first scan, one time in a server process
const rules = (): Compiled[] => compiled ??= (RULES.rules as Rule[]).map((r) => ({ id: r.id, find: new RegExp(r.regex, "g"), keywords: r.keywords,
  entropy: r.entropy ?? 0, secretGroup: r.secretGroup ?? 0, allow: [allowOf(RULES.allow), ...(r.allow ?? []).map(allowOf)] }));

/** Shannon's entropy in bits for each character, as gitleaks computes it. */
export function entropy(text: string): number {
  const counts = new Map<string, number>();
  for (const c of text) counts.set(c, (counts.get(c) ?? 0) + 1);
  const n = Buffer.byteLength(text); let e = 0;
  for (const k of counts.values()) e -= (k / n) * Math.log2(k / n);
  return e;
}

/** The secret of a match: gitleaks reads the match again with the same rule and takes its group. */
function secretOf(r: Compiled, match: string): string {
  r.find.lastIndex = 0; const g = r.find.exec(match);
  if (!g) return match;
  if (r.secretGroup > 0) return g[r.secretGroup] ?? "";
  return g.slice(1).find((x) => x) ?? match;
}

/** A text and, for each of its characters, the line of the first text that it comes from. */
type Layer = { text: string; line: Uint32Array };
function layerOf(text: string): Layer {
  const line = new Uint32Array(text.length); let n = 1;
  for (let i = 0; i < text.length; i++) { line[i] = n; if (text[i] === "\n") n++; }
  return withLineFeeds({ text, line });
}
/** The layer with one line feed for each end of a line. */
function withLineFeeds({ text, line }: Layer): Layer {
  if (!text.includes("\r")) return { text, line };
  const keep: number[] = [];
  for (let i = 0; i < text.length; i++) if (text[i] !== "\r" || text[i + 1] !== "\n") keep.push(i);
  return { text: text.replace(/\r\n?/g, "\n"), line: Uint32Array.from(keep, (i) => line[i]) };
}

function findIn({ text, line }: Layer, out: Map<string, SecretFlag>): void {
  const lower = text.toLowerCase();
  for (const r of rules()) {
    if (!r.keywords.some((k) => lower.includes(k))) continue;
    const at: [number, string][] = [];
    r.find.lastIndex = 0;
    for (let m = r.find.exec(text); m; m = r.find.exec(text)) { at.push([m.index, m[0]]); if (m[0] === "") r.find.lastIndex++; }
    for (const [start, whole] of at) {
      const match = whole.replace(/^\n+|\n+$/g, ""); if (match === "") continue;
      const secret = secretOf(r, match);
      if (r.entropy && entropy(secret) <= r.entropy) continue;
      const low = secret.toLowerCase();
      if (r.allow.some((a) => a.regexes.some((x) => x.test(secret)) || a.stopwords.some((w) => low.includes(w)))) continue;
      const first = start + whole.indexOf(match);
      const from = line[first]; const to = line[first + match.length - 1];
      out.set(`${from}:${to}:${r.id}`, { from, to, rule: r.id });
    }
  }
}

const printable = (s: string) => s !== "" && /^[\t\n\r\x20-\x7e]+$/.test(s);
/** The forms that gitleaks decodes, in its order: how to find a part, and its text (null when the part is not in that form). */
const ENCODINGS: readonly [find: RegExp, decode: (part: string) => string | null][] = [
  [/(?:%[0-9A-Fa-f]{2}[^\s%]*)+/g, (p) => p.replace(/%([0-9A-Fa-f]{2})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16)))],
  [/(?:U\+[0-9A-Fa-f]{4}(?:\s|$))+|(?:\\{1,2}[uU][0-9A-Fa-f]{4})+/g, (p) => (p.match(/[0-9A-Fa-f]{4}/g) ?? []).map((h) => String.fromCharCode(parseInt(h, 16))).join("")],
  [/[0-9A-Fa-f]{32,}/g, (p) => (p.length % 2 ? null : Buffer.from(p, "hex").toString("latin1"))],
  [/[\w/+-]{16,}={0,3}/g, (p) => Buffer.from(p, "base64").toString("latin1")],
];

/** The text with each encoded part replaced by its own text, or null when it holds none. */
function decoded({ text, line }: Layer): Layer | null {
  const parts: { from: number; to: number; text: string }[] = [];
  for (const [find, decode] of ENCODINGS) {
    for (const m of text.matchAll(find)) {
      const from = m.index; const to = from + m[0].length;
      const t = decode(m[0]);
      if (t !== null && printable(t) && !parts.some((p) => from < p.to && p.from < to)) parts.push({ from, to, text: t });
    }
  }
  if (parts.length === 0) return null;
  parts.sort((a, b) => a.from - b.from);
  const texts: string[] = []; const lines: number[] = []; let i = 0;
  const keep = (to: number) => { texts.push(text.slice(i, to)); for (; i < to; i++) lines.push(line[i]); };
  for (const p of parts) { keep(p.from); texts.push(p.text); for (let k = 0; k < p.text.length; k++) lines.push(line[p.from]); i = p.to; }
  keep(text.length);
  return withLineFeeds({ text: texts.join(""), line: Uint32Array.from(lines) });
}

/** Each secret that the rules find in the text, in the order of its lines. The rules read the text as written, and also without the
 *  characters that draw nothing: one of them inside a key would hide the key. A finding in either form counts. */
export function secretFlags(text: string): SecretFlag[] {
  const out = new Map<string, SecretFlag>();
  for (const form of new Set([text, withoutUnseen(text)])) {
    let layer: Layer | null = layerOf(form);
    for (let n = 0; layer && n <= DECODE_DEPTH; n++) { findIn(layer, out); layer = decoded(layer); }
  }
  return [...out.values()].sort((a, b) => a.from - b.from || a.to - b.to || (a.rule < b.rule ? -1 : 1));
}
