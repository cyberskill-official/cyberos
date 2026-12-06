// SQL text helpers for the static checks of the tests (tests/keys_export_denylist.test.ts, tests/god_set_aside_sdd.test.ts). One
// scanner reads a function or view body from left to right. It finds each comment and each literal outside a comment. It reads
// each such literal as one piece. Thus a "--" in a literal does not start a comment, and a quote in a comment does not start a
// literal. Two string constants with only white space between them, a line break in it, are one literal, as in PostgreSQL.

/** A literal as the scanner found it. `raw` is its source text with the quotes. `body` is its content, with each doubled quote
 *  as one quote. `text` is `body` with each quote as a space, so the content cannot look like a second literal. In an escape
 *  string (E'...') and in a Unicode string (U&'...'), `body` and `text` have each escape decoded. */
type Literal = { raw: string; body: string; text: string };
/** A double-quoted name as the scanner found it. `raw` is its source text. `name` is the name without the quotes, with each
 *  doubled quote as one quote. In a Unicode name (U&"..."), `name` has each escape decoded. */
type Name = { raw: string; name: string };

/** The escapes of a Unicode string or name with the default escape character: \\, \XXXX and \+XXXXXX. A UESCAPE clause, which
 *  sets another escape character, is not decoded. */
const decodeUnicode = (s: string): string =>
  s.replace(/\\(\\|[0-9A-Fa-f]{4}|\+[0-9A-Fa-f]{6})/g, (_, g: string) => (g === "\\" ? "\\" : String.fromCodePoint(parseInt(g.replace("+", ""), 16))));

/** The backslash escape of an escape string (E'...') that starts at src[i]: \b, \f, \n, \r and \t; an octal escape of one to
 *  three digits (the low byte); \x with one or two hex digits; \uXXXX; \UXXXXXXXX. Each other \c gives c, also \\ and \'. The
 *  result is the same as in PostgreSQL when it is ASCII. An octal or hex escape gives one byte. Here a byte from 0x80 to 0xff
 *  becomes the Latin-1 character of that code, not a byte of UTF-8. It returns the decoded text and the length of the escape in
 *  the source. */
function decodeBackslash(src: string, i: number): [string, number] {
  const c = src[i + 1];
  if (c === undefined) return ["", 1];
  const simple: Record<string, string> = { b: "\b", f: "\f", n: "\n", r: "\r", t: "\t" };
  if (c in simple) return [simple[c], 2];
  const octal = /^[0-7]{1,3}/.exec(src.slice(i + 1, i + 4))?.[0];
  if (octal) return [String.fromCharCode(parseInt(octal, 8) & 0xff), 1 + octal.length];
  const hex = c === "x" ? /^[0-9A-Fa-f]{1,2}/.exec(src.slice(i + 2, i + 4))?.[0] : undefined;
  if (hex) return [String.fromCharCode(parseInt(hex, 16)), 2 + hex.length];
  const wide = c === "u" ? 4 : c === "U" ? 8 : 0;
  const code = src.slice(i + 2, i + 2 + wide);
  if (wide && new RegExp(`^[0-9A-Fa-f]{${wide}}$`).test(code)) return [String.fromCodePoint(parseInt(code, 16)), 2 + wide];
  return [c, 2];
}

/** A dollar tag at lastIndex: $$ or $tag$, with a tag of any length. */
const TAG = /\$(?:[A-Za-z_][A-Za-z0-9_]*)?\$/y;
/** At lastIndex, after the closing quote of a string: white space with a line break, then an opening quote. PostgreSQL then
 *  reads the next string as more of the same string, in the same mode (scan.l, quotecontinue). Before the first line break,
 *  the white space can hold one "--" comment, which goes to the end of the line. After it, each line can be white space or a
 *  "--" comment that ends with a line break. Each part of the pattern starts with a character that no other part at that
 *  point can start with, and each comment ends only at a line break. Thus each character and each comment matches in one way
 *  only, and a failed match takes linear time (review of 5ca8554b1, M-1). */
const CONTINUE = /[ \t\f\v]*(?:--[^\n\r]*)?[\n\r](?:[ \t\n\r\f\v]|--[^\n\r]*[\n\r])*'/y;

/** The scanner. It drops a "--" comment and a block comment that are outside a literal; each comment becomes one space. A "--"
 *  comment ends at a line feed or a carriage return. Block comments can nest. It finds a single-quoted string, an escape
 *  string (E'...', with backslash escapes that it decodes), a Unicode string (U&'...') and a dollar-quoted string ($$...$$ or
 *  $tag$...$tag$, with a tag of any length), and writes what `literal` returns for each. In an escape string, \' and '' are
 *  each one quote, so the string does not end there. When white space with a line break and then a quote follow the closing
 *  quote, the string goes on in the same mode (CONTINUE). It finds a double-quoted name, also a Unicode name (U&"..."), and
 *  writes what `name` returns for each. */
function scan(src: string, literal: (l: Literal) => string, name: (q: Name) => string): string {
  const word = (ch: string | undefined) => ch !== undefined && /[A-Za-z0-9_$]/.test(ch);
  let out = ""; let i = 0; const n = src.length;
  while (i < n) {
    const c = src[i]; const d = src[i + 1];
    if (c === "-" && d === "-") { i += 2; while (i < n && src[i] !== "\n" && src[i] !== "\r") i++; out += " "; continue; }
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
        if (escape && src[i] === "\\") { const [t, len] = decodeBackslash(src, i); s += t; i += len; continue; }
        if (src[i] === "'") {
          if (src[i + 1] === "'") { s += "'"; i += 2; continue; }
          CONTINUE.lastIndex = i + 1;
          if (CONTINUE.test(src)) { i = CONTINUE.lastIndex; continue; }
          i++; break;
        }
        s += src[i++];
      }
      const body = unicode ? decodeUnicode(s) : s;
      out += literal({ raw: src.slice(start, i), body, text: body.replace(/'/g, " ") }); continue;
    }
    let tag: string | undefined;
    if (c === "$" && !word(src[i - 1])) { TAG.lastIndex = i; tag = TAG.exec(src)?.[0]; }
    if (tag) {
      const e = src.indexOf(tag, i + tag.length); const end = e < 0 ? n : e; const stop = e < 0 ? n : end + tag.length;
      const body = src.slice(i + tag.length, end);
      out += literal({ raw: src.slice(i, stop), body, text: body.replace(/'/g, " ") }); i = stop; continue;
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

/** The text of a literal for lexSql. A literal can hold SQL that execute runs, and that SQL can hold a literal, also an escape
 *  string. So the scanner reads the content again as SQL, at each depth. There it decodes each inner literal and each inner
 *  name, and drops each comment. The recursion ends: the body of an inner literal is shorter than the body that holds it. When
 *  the result is not the same as `text`, the text is `text`, a space and the result, with each quote as a space. A simple
 *  literal, such as 'god_delete', stays as it is. */
function literalText(l: Literal): string {
  const inner = scan(l.body, (x) => ` ${literalText(x)} `, (q) => ` ${q.name} `).replace(/'/g, " ");
  const flat = (t: string) => t.replace(/\s+/g, " ").trim();
  return flat(inner) === flat(l.text) ? l.text : `${l.text} ${inner}`;
}

/** The body without its comments, in lower case. Each literal becomes '<text>' (literalText()), also a dollar-quoted string,
 *  an escape string and a Unicode string. Each double-quoted name becomes "<name>", with a Unicode name decoded. */
export const lexSql = (src: string): string =>
  scan(src, (l) => `'${literalText(l)}'`, (q) => `"${q.name.replace(/"/g, '""')}"`).toLowerCase();
