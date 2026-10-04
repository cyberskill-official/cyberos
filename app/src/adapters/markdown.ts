// Safe rendering of native free text into toolkit Markdown. Native text is data: it must not be able to forge structure in the
// projection (a task line, a heading, front matter, an HTML comment that hides content, a fenced block that swallows the rest).
// Lines are kept, line starts that Markdown or the toolkits would parse as structure are backslash-escaped, comment markers are
// broken, and C0 control characters other than tab and newline are shown as \uXXXX. Unicode text is otherwise preserved.

const LEADING = /^(\s*)(#{1,6}\s|[-*+]\s|\d+[.)]\s|>|\||`{3,}|~{3,}|-{3,}\s*$|={3,}\s*$|<|(?:FROM|TO):)/;   // FROM:/TO: = OpenSpec rename pairs
export function escapeText(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    // eslint-disable-next-line no-control-regex -- matching control characters is the point: they are escaped, never emitted raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`)
    .split("\n")
    .map((line) => line.replace(LEADING, (_m, ws: string, tok: string) => `${ws}\\${tok}`).replace(/<!--/g, "<\\!--").replace(/-->/g, "--\\>"))
    .join("\n");
}
/** Inline text (one line): newlines become spaces, then escaped. */
export const inline = (text: string) => escapeText(text.replace(/\s*\n\s*/g, " ").trim());
/** A value that is text, or structured JSON shown verbatim in a fenced block (fence longer than any backtick run inside). */
export function block(value: unknown): string {
  if (typeof value === "string") return escapeText(value);
  const json = JSON.stringify(value, null, 2) ?? "null";
  const longest = Math.max(2, ...Array.from(json.matchAll(/`+/g), (m) => m[0].length));
  const fence = "`".repeat(longest + 1);
  return `${fence}json\n${json}\n${fence}`;
}
export const slug = (s: string) =>
  s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "feature";
