#!/usr/bin/env node
// The secret rules of the preview of a note (T-NOTE01-01; spec REQ-NOTE-02; plan section 26).
// The kit's scan reads .github/gitleaks.toml. The application cannot run the gitleaks program. So this script exports the same
// rules, one time, into app/src/domain/noteSecretRules.json, which the release holds and app/src/domain/noteScan.ts reads.
//
//   node scripts/gitleaks-rules.mjs           write the rules file again: the one command after a change of .github/gitleaks.toml
//   node scripts/gitleaks-rules.mjs --check   exit 1 when the rules file is not the export of .github/gitleaks.toml
//
// The export changes the form of a rule and not its meaning. gitleaks uses Go's regular expressions (RE2). goToJs writes each one
// as a JavaScript expression without flags: (?i) becomes both cases of each letter, \s and . get Go's meaning, \z becomes "the end
// of the text", and a named group becomes a numbered group. A form that goToJs does not know is an error, so a new gitleaks
// version cannot lose a rule without a message. A rule that is only for a path is left out: a note has no path. gitleaks leaves
// such a rule out too when the path does not match.
//
// One meaning changes, for speed. A set that leaves out the line feed also leaves out the carriage return. Two rules have a repeat of
// "an end of a line, then the rest of the line". Go's engine has no backtracking. In JavaScript, a carriage return that both parts
// match makes the time double with each character. noteScan.ts changes each carriage return to a line feed before it uses a rule. So
// one or a few carriage returns lose no finding. There is one limit: a curl command with more than 10 line ends in a row before the
// secret is not found. gitleaks finds it when these are carriage returns. Only a text that somebody builds for this has that form.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const appDir = join(dirname(fileURLToPath(import.meta.url)), "..");
export const RULES_SOURCE = join(appDir, "..", ".github", "gitleaks.toml");
export const RULES_FILE = join(appDir, "src", "domain", "noteSecretRules.json");

/** The part of TOML that gitleaks's rules file uses: tables, lists of tables, text, numbers and lists of text. */
export function parseToml(text) {
  const root = {}; let at = root; let i = 0;
  const bad = (what) => new Error(`gitleaks.toml, line ${text.slice(0, i).split("\n").length}: ${what}`);
  const skip = (newlines) => {
    for (;;) {
      if (text[i] === "#") while (i < text.length && text[i] !== "\n") i++;
      else if (text[i] === " " || text[i] === "\t" || text[i] === "\r" || (newlines && text[i] === "\n")) i++;
      else return;
    }
  };
  const str = () => {
    if (text.startsWith("'''", i)) {
      const end = text.indexOf("'''", i + 3); if (end < 0) throw bad("a text has no end");
      const v = text.slice(i + 3, end); i = end + 3; return v.replace(/^\n/, "");
    }
    if (text.startsWith('"""', i)) throw bad("a text in three double quotes is not known here");
    if (text[i] === "'") { const end = text.indexOf("'", i + 1); const v = text.slice(i + 1, end); i = end + 1; return v; }
    const m = /^"(?:[^"\\\n]|\\.)*"/.exec(text.slice(i, i + 4000)); if (!m) throw bad("a text is expected");
    i += m[0].length; return JSON.parse(m[0]);
  };
  const value = () => {
    if (text[i] === '"' || text[i] === "'") return str();
    if (text[i] === "[") {
      const out = []; i++;
      for (skip(true); text[i] !== "]"; skip(true)) {
        out.push(value()); skip(true);
        if (text[i] === ",") i++; else if (text[i] !== "]") throw bad("a comma or ] is expected");
      }
      i++; return out;
    }
    const m = /^(?:true|false|-?\d+(?:\.\d+)?)(?![\w.])/.exec(text.slice(i, i + 40)); if (!m) throw bad("a value is expected");
    i += m[0].length; return JSON.parse(m[0]);
  };
  for (skip(true); i < text.length; skip(true)) {
    const table = /^(\[\[?)([\w.]+)(\]\]?)/.exec(text.slice(i, i + 200));
    if (table) {
      if (table[1].length !== table[3].length) throw bad("a table header has no end");
      const keys = table[2].split("."); let p = root;
      for (const k of keys.slice(0, -1)) { p[k] ??= {}; p = Array.isArray(p[k]) ? p[k].at(-1) : p[k]; }
      const last = keys.at(-1);
      if (table[1] === "[[") { (p[last] ??= []).push({}); at = p[last].at(-1); } else at = p[last] ??= {};
      i += table[0].length;
    } else {
      const key = /^([\w-]+)[ \t]*=[ \t]*/.exec(text.slice(i, i + 200)); if (!key) throw bad("a key or a table is expected");
      i += key[0].length; at[key[1]] = value();
    }
    skip(false);
    if (i < text.length && text[i] !== "\n") throw bad("the end of the line is expected");
  }
  return root;
}

const letter = (c) => /^[A-Za-z]$/.test(c);
const swap = (c) => (c === c.toLowerCase() ? c.toUpperCase() : c.toLowerCase());
const SPACE = "\\t\\n\\f\\r ";   // Go's \s: JavaScript's also has the vertical tab and the spaces of Unicode
const POSIX = { alnum: "0-9A-Za-z", alpha: "A-Za-z", digit: "0-9", lower: "a-z", upper: "A-Z", word: "\\w", space: "\\t\\n\\v\\f\\r ", xdigit: "0-9A-Fa-f" };

/** A Go (RE2) expression of gitleaks as a JavaScript expression without flags. It throws on a form that it does not know. */
export function goToJs(src) {
  const bad = (what) => new Error(`${what} in the expression ${src}`);
  let i = 0; let out = "";
  const stack = []; let f = { i: false, s: false };
  // a rule whose text is itself a key's fixed start would flag the rules file in the gate's scan: each 16th plain letter or digit of a
  // long text is a class of one character, which matches the same text
  let run = 0;
  const plainRun = (c) => { run = !f.i && /^[0-9A-Za-z]$/.test(c) ? run + 1 : 0; return run > 0 && run % 16 === 0; };
  const lit = (c) => (plainRun(c) ? `[${c}]` : f.i && letter(c) ? `[${c}${swap(c)}]` : /[\\^$.*+?()[\]{}|/]/.test(c) ? `\\${c}` : c);
  /** The character of \xNN or of an escaped sign, or null when the escape names a class or a place. */
  const escaped = () => {
    const c = src[i + 1];
    if (c === "x") {
      const m = /^\\x([0-9A-Fa-f]{2})/.exec(src.slice(i)); if (!m) throw bad("an \\x that is not known");
      i += 4; return String.fromCharCode(parseInt(m[1], 16));
    }
    const control = { n: "\n", r: "\r", t: "\t", f: "\f", v: "\v" }[c];
    if (control !== undefined) { i += 2; return control; }
    if (c !== undefined && !/[0-9A-Za-z]/.test(c)) { i += 2; return c; }
    return null;
  };
  const show = (c) => ({ "\n": "\\n", "\r": "\\r", "\t": "\\t", "\f": "\\f", "\v": "\\v" }[c] ?? c);
  const inClass = (c) => (/[\\\]^[-]/.test(c) ? `\\${c}` : show(c));
  const cls = () => {
    let r = "["; i++;
    if (src[i] === "^") { r += "^"; i++; }
    for (let first = true; first || src[i] !== "]"; first = false) {
      if (i >= src.length) throw bad("a class without an end");
      if (src.startsWith("[:", i)) {
        const m = /^\[:(\w+):\]/.exec(src.slice(i)); if (!m || !Object.hasOwn(POSIX, m[1])) throw bad("a named class that is not known");
        r += POSIX[m[1]]; i += m[0].length; continue;
      }
      if (src[i] === "\\" && /[wWdDsS]/.test(src[i + 1])) {
        const c = src[i + 1]; if (c === "S") throw bad("\\S in a class with other characters");
        r += c === "s" ? SPACE : `\\${c}`; i += 2; continue;
      }
      const one = () => { if (src[i] !== "\\") return src[i++]; const c = escaped(); if (c === null) throw bad("an escape in a class that is not known"); return c; };
      const a = one(); let b = a;
      if (src[i] === "-" && src[i + 1] !== "]" && !(src[i + 1] === "\\" && /[wWdDsS]/.test(src[i + 2]))) { i++; b = one(); }
      r += a === b ? inClass(a) : `${inClass(a)}-${inClass(b)}`;
      if (!f.i) continue;
      if (a === b) { if (letter(a)) r += swap(a); continue; }
      for (const [lo, hi] of [["a", "z"], ["A", "Z"]]) {   // the letters of the range, in the other case
        const x = a > lo ? a : lo; const y = b < hi ? b : hi;
        if (x <= y) r += `${swap(x)}-${swap(y)}`;
      }
    }
    if (r.startsWith("[^") && r.includes("\\n") && !r.includes("\\r")) r += "\\r";   // see "for speed" at the top
    i++; return `${r}]`;
  };
  while (i < src.length) {
    const c = src[i];
    if (c === "[") { out += /^\[\\s\\S-?\]/.test(src.slice(i)) ? (i += src.slice(i).indexOf("]") + 1, "[\\s\\S]") : cls(); continue; }
    if (c === "(") {
      const flags = /^\(\?([a-z]*)(?:-([a-z]+))?([:)])/.exec(src.slice(i));
      const named = /^\(\?P<\w+>/.exec(src.slice(i));
      if (flags) {
        const g = { ...f };
        for (const [set, on] of [[flags[1], true], [flags[2] ?? "", false]]) for (const x of set) { if (x !== "i" && x !== "s") throw bad(`the flag ${x}`); g[x] = on; }
        if (flags[3] === ":") { stack.push(f); out += "(?:"; }
        f = g; i += flags[0].length; continue;
      }
      if (src[i + 1] === "?" && !named) throw bad("a group that is not known");
      stack.push(f); out += "("; i += named ? named[0].length : 1; continue;
    }
    if (c === ")") { if (!stack.length) throw bad("a group without a start"); f = stack.pop(); out += ")"; i++; continue; }
    if (c === ".") { out += f.s ? "[\\s\\S]" : "[^\\n\\r]"; i++; continue; }
    if (c === "\\") {
      const place = { z: "(?![\\s\\S])", A: "^", b: "\\b", B: "\\B", w: "\\w", W: "\\W", d: "\\d", D: "\\D", s: `[${SPACE}]`, S: `[^${SPACE}]` }[src[i + 1]];
      if (place !== undefined) { out += place; i += 2; continue; }
      const e = escaped(); if (e === null) throw bad(`the escape \\${src[i + 1]}`);
      out += show(lit(e)); continue;
    }
    if (c === "{") {
      const m = /^\{\d+(?:,\d*)?\}/.exec(src.slice(i));
      if (m) { out += m[0]; i += m[0].length; } else { out += "\\{"; i++; }
      continue;
    }
    if ("^$*+?|".includes(c)) { out += c; i++; continue; }
    out += c === "}" || c === "]" || c === "/" ? `\\${c}` : lit(c); i++;
  }
  if (stack.length) throw bad("a group without an end");
  new RegExp(out);
  return out;
}

/** The rules file: each rule of the TOML text that reads text, in the order of the source. */
export function exportRules(toml) {
  const d = parseToml(toml);
  const known = (o, keys, what) => { for (const k of Object.keys(o)) if (!keys.includes(k)) throw new Error(`${what}: the key ${k} is not known here`); };
  const allow = (a, what) => {
    known(a, ["description", "regexes", "stopwords", "paths"], what);
    return { ...(a.regexes ? { regexes: a.regexes.map(goToJs) } : {}), ...(a.stopwords ? { stopwords: a.stopwords.map((x) => x.toLowerCase()) } : {}) };
  };
  known(d, ["title", "minVersion", "allowlist", "rules"], "gitleaks.toml");
  const rules = d.rules.filter((r) => r.path === undefined).map((r) => {
    known(r, ["id", "description", "regex", "keywords", "entropy", "secretGroup", "allowlists"], r.id);
    if (!r.keywords?.length) throw new Error(`${r.id}: a rule without a keyword is not known here`);
    return { id: r.id, regex: goToJs(r.regex), keywords: r.keywords.map((k) => k.toLowerCase()), ...(r.entropy ? { entropy: r.entropy } : {}),
      ...(r.secretGroup ? { secretGroup: r.secretGroup } : {}), ...(r.allowlists ? { allow: r.allowlists.map((a) => allow(a, r.id)) } : {}) };
  });
  return { source: ".github/gitleaks.toml", source_sha256: createHash("sha256").update(toml).digest("hex"), allow: allow(d.allowlist, "allowlist"), rules };
}

/** The bytes of the rules file: one line for each rule, so a change of one rule is a change of one line. */
export function rulesText(toml) {
  const { rules, ...head } = exportRules(toml);
  return `${JSON.stringify(head).slice(0, -1)},"rules":[\n${rules.map((r) => JSON.stringify(r)).join(",\n")}\n]}\n`;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const text = rulesText(readFileSync(RULES_SOURCE, "utf8")); const file = relative(process.cwd(), RULES_FILE);
  if (process.argv.includes("--check")) {
    if (!existsSync(RULES_FILE) || readFileSync(RULES_FILE, "utf8") !== text) {
      console.error(`${file} is not the export of .github/gitleaks.toml. Run: (cd app && node scripts/gitleaks-rules.mjs)`); process.exit(1);
    }
    console.log(`${file} is current`);
  } else { writeFileSync(RULES_FILE, text); console.log(`${file} written`); }
}
