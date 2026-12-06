// SQL text helpers for the static checks of the tests (tests/keys_export_denylist.test.ts, tests/god_set_aside_sdd.test.ts). One
// scanner reads a function or view body from left to right. It finds each comment and each literal outside a comment. It reads
// each such literal as one piece. Thus a "--" in a literal does not start a comment, and a quote in a comment does not start a
// literal.

/** A literal as the scanner found it. `raw` is its source text with the quotes. `text` is its content: each quote and each
 *  backslash escape in it becomes a space, so the content cannot look like a second literal. In a Unicode string (U&'...'),
 *  `text` has each escape decoded first. */
type Literal = { raw: string; text: string };
/** A double-quoted name as the scanner found it. `raw` is its source text. `name` is the name without the quotes, with each
 *  doubled quote as one quote. In a Unicode name (U&"..."), `name` has each escape decoded. */
type Name = { raw: string; name: string };

/** The escapes of a Unicode string or name with the default escape character: \\, \XXXX and \+XXXXXX. A UESCAPE clause, which
 *  sets another escape character, is not decoded. */
const decodeUnicode = (s: string): string =>
  s.replace(/\\(\\|[0-9A-Fa-f]{4}|\+[0-9A-Fa-f]{6})/g, (_, g: string) => (g === "\\" ? "\\" : String.fromCodePoint(parseInt(g.replace("+", ""), 16))));

/** The scanner. It drops a "--" comment and a block comment that are outside a literal; each comment becomes one space. Block
 *  comments can nest. It finds a single-quoted string, an escape string (E'...', with backslash escapes), a Unicode string
 *  (U&'...') and a dollar-quoted string ($$...$$ or $tag$...$tag$), and writes what `literal` returns for each. It finds a
 *  double-quoted name, also a Unicode name (U&"..."), and writes what `name` returns for each. */
function scan(src: string, literal: (l: Literal) => string, name: (q: Name) => string): string {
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
    const unicode = (c === "u" || c === "U") && d === "&" && (src[i + 2] === "'" || src[i + 2] === '"') && !word(src[i - 1]);
    const escape = (c === "e" || c === "E") && d === "'" && !word(src[i - 1]);
    if (c === "'" || escape || (unicode && src[i + 2] === "'")) {
      const start = i; i += unicode ? 3 : escape ? 2 : 1; let s = "";
      while (i < n) {
        if (escape && src[i] === "\\") { s += " "; i += 2; continue; }
        if (src[i] === "'") { if (src[i + 1] === "'") { s += "'"; i += 2; continue; } i++; break; }
        s += src[i++];
      }
      out += literal({ raw: src.slice(start, i), text: (unicode ? decodeUnicode(s) : s).replace(/'/g, " ") }); continue;
    }
    const tag = c === "$" && !word(src[i - 1]) ? /^\$(?:[A-Za-z_][A-Za-z0-9_]*)?\$/.exec(src.slice(i, i + 65))?.[0] : undefined;
    if (tag) {
      const e = src.indexOf(tag, i + tag.length); const end = e < 0 ? n : e; const stop = e < 0 ? n : end + tag.length;
      out += literal({ raw: src.slice(i, stop), text: src.slice(i + tag.length, end).replace(/'/g, " ") }); i = stop; continue;
    }
    if (c === '"' || unicode) {
      const open = unicode ? i + 2 : i; let j = open + 1;
      while (j < n && !(src[j] === '"' && src[j + 1] !== '"')) j += src[j] === '"' ? 2 : 1;
      const plain = src.slice(open + 1, j).replace(/""/g, '"');
      out += name({ raw: src.slice(i, j + 1), name: unicode ? decodeUnicode(plain) : plain }); i = j + 1; continue;
    }
    out += c; i++;
  }
  return out;
}

/** The body without its comments. Each literal and each name stays as it is in the source. */
export const stripSqlComments = (src: string): string => scan(src, (l) => l.raw, (q) => q.raw);

/** The body without its comments, in lower case. Each literal becomes '<text>', also a dollar-quoted string, an escape string
 *  and a Unicode string. Each double-quoted name becomes "<name>", with a Unicode name decoded. */
export const lexSql = (src: string): string =>
  scan(src, (l) => `'${l.text}'`, (q) => `"${q.name.replace(/"/g, '""')}"`).toLowerCase();
