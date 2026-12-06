// SQL text helpers for the static checks of the tests (tests/keys_export_denylist.test.ts, tests/god_set_aside_sdd.test.ts). One
// scanner reads a function or view body from left to right. It finds each comment and each literal that is outside a comment, and
// each literal that is outside a comment is read as one piece. Thus a "--" in a literal does not start a comment, and a quote in
// a comment does not start a literal.

/** A literal as the scanner found it. `raw` is its source text with the quotes. `text` is its content: each quote and each
 *  backslash escape in it becomes a space, so the content cannot look like a second literal. */
type Literal = { raw: string; text: string };

/** The scanner. It drops a "--" comment and a block comment that are outside a literal; each comment becomes one space. Block
 *  comments can nest. It finds a single-quoted string, an escape string (E'...', with backslash escapes) and a dollar-quoted
 *  string ($$...$$ or $tag$...$tag$), and writes what `literal` returns for each. It keeps a double-quoted name as it is. */
function scan(src: string, literal: (l: Literal) => string): string {
  const word = (ch: string | undefined) => ch !== undefined && /[A-Za-z0-9_$]/.test(ch);
  let out = ""; let i = 0; const n = src.length;
  while (i < n) {
    const c = src[i]; const d = src[i + 1];
    if (c === "-" && d === "-") { const e = src.indexOf("\n", i); i = e < 0 ? n : e; out += " "; continue; }
    if (c === "/" && d === "*") {
      let depth = 1; i += 2;
      while (i < n && depth > 0) {
        if (src.startsWith("/*", i)) { depth++; i += 2; } else if (src.startsWith("*/", i)) { depth--; i += 2; } else i++;
      }
      out += " "; continue;
    }
    const escape = (c === "e" || c === "E") && d === "'" && !word(src[i - 1]);
    if (c === "'" || escape) {
      const start = i; i += escape ? 2 : 1; let s = "";
      while (i < n) {
        if (escape && src[i] === "\\") { s += " "; i += 2; continue; }
        if (src[i] === "'") { if (src[i + 1] === "'") { s += " "; i += 2; continue; } i++; break; }
        s += src[i++];
      }
      out += literal({ raw: src.slice(start, i), text: s }); continue;
    }
    const tag = c === "$" && !word(src[i - 1]) ? /^\$(?:[A-Za-z_][A-Za-z0-9_]*)?\$/.exec(src.slice(i, i + 65))?.[0] : undefined;
    if (tag) {
      const e = src.indexOf(tag, i + tag.length); const end = e < 0 ? n : e; const stop = e < 0 ? n : end + tag.length;
      out += literal({ raw: src.slice(i, stop), text: src.slice(i + tag.length, end).replace(/'/g, " ") }); i = stop; continue;
    }
    if (c === '"') {
      let j = i + 1;
      while (j < n && !(src[j] === '"' && src[j + 1] !== '"')) j += src[j] === '"' ? 2 : 1;
      out += src.slice(i, j + 1); i = j + 1; continue;
    }
    out += c; i++;
  }
  return out;
}

/** The body without its comments. Each literal stays as it is in the source. */
export const stripSqlComments = (src: string): string => scan(src, (l) => l.raw);

/** The body without its comments, in lower case. Each literal becomes '<text>', also a dollar-quoted string and an escape
 *  string. */
export const lexSql = (src: string): string => scan(src, (l) => `'${l.text}'`).toLowerCase();
