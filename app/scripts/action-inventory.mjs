// The action inventory (T-UX01-02; plan §6 row 71, plan §16 "Measures"; REQ-UI-06): every request the screens can send, as a
// sorted set of "METHOD route" lines, read from the source of app/src/app and app/src/ui (route handlers under app/src/app/api
// and app/src/app/auth are the receivers, not screens). A route is a string or template literal starting with /api/ or /auth/;
// its method comes from where it is used:
//   api(url, body?, method?) and the wrappers that pass the same three arguments (call, d.call): the method argument, else POST
//     with a body and GET without;  del(url, …): DELETE;  { url, method? } (the action hook's call): its method, else POST;
//   <form action> its method attribute, else GET;  href: GET;  fetch(url, { method }): that method, else GET.
// A template value is written `:param`, and `${c ? "a" : "b"}` gives both routes; a query string is dropped. A fetch to an address
// computed at run time is listed by its expression. A literal in any other place is listed with method "?", which the test refuses.
//   node scripts/action-inventory.mjs            print the inventory
//   node scripts/action-inventory.mjs --check F  exit 1 and name the differences when it is not the set in file F
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const APP = fileURLToPath(new URL("..", import.meta.url));
const THREE_ARGS = new Set(["api", "call", "d.call"]);

function files(dir, app) {
  return readdirSync(dir).sort().flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return p === join(app, "src/app/api") || p === join(app, "src/app/auth") ? [] : files(p, app);
    return /\.tsx?$/.test(n) ? [p] : [];
  });
}

/** The routes a literal names: template values as `:param`, a two-literal conditional as both. */
function routes(node) {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return [node.text];
  let out = [node.head.text];
  for (const span of node.templateSpans) {
    const e = span.expression;
    const alts = ts.isConditionalExpression(e) && ts.isStringLiteral(e.whenTrue) && ts.isStringLiteral(e.whenFalse) ? [e.whenTrue.text, e.whenFalse.text] : [":param"];
    out = out.flatMap((o) => alts.map((a) => o + a + span.literal.text));
  }
  return out;
}
const clean = (r) => r.split("?")[0];
const literalMethod = (n) => (n && (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) ? n.text.toUpperCase() : null);
const prop = (obj, name) => {
  const p = obj.properties.find((x) => (ts.isPropertyAssignment(x) || ts.isShorthandPropertyAssignment(x)) && x.name.getText() === name);
  return p && (ts.isPropertyAssignment(p) ? p.initializer : p.name);
};

/** The method of the request a route literal is sent with, from its place in the source; null when it is not a request. */
function methodAt(lit) {
  const p = lit.parent;
  if (ts.isCallExpression(p) && p.arguments[0] === lit) {
    const callee = p.expression.getText();
    if (THREE_ARGS.has(callee)) {
      const m = literalMethod(p.arguments[2]);
      if (m) return m;
      const body = p.arguments[1];
      return body && !(ts.isIdentifier(body) && body.text === "undefined") ? "POST" : "GET";
    }
    if (callee === "del") return "DELETE";
    if (callee === "fetch") { const o = p.arguments[1]; return (o && ts.isObjectLiteralExpression(o) && literalMethod(prop(o, "method"))) || "GET"; }
    return "?";
  }
  if (ts.isPropertyAssignment(p) && p.name.getText() === "url" && ts.isObjectLiteralExpression(p.parent)) return literalMethod(prop(p.parent, "method")) ?? "POST";
  const attr = ts.isJsxExpression(p) ? p.parent : p;
  if (ts.isJsxAttribute(attr)) {
    const name = attr.name.getText();
    if (name === "href") return "GET";
    if (name === "action") {
      const m = attr.parent.properties.find((a) => ts.isJsxAttribute(a) && a.name.getText() === "method");
      return (m?.initializer && literalMethod(m.initializer)) || "GET";
    }
  }
  return "?";
}

/** The inventory of the source under `app` (default: this app), sorted, one "METHOD route" per line; with `sites`, each line
 *  also names its file and line. */
export function inventory(app = APP, { sites = false } = {}) {
  const out = new Set();
  for (const f of [...files(join(app, "src/app"), app), ...files(join(app, "src/ui"), app)]) {
    const src = ts.createSourceFile(f, readFileSync(f, "utf8"), ts.ScriptTarget.Latest, true, f.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const at = (n) => (sites ? `  ${relative(app, f)}:${src.getLineAndCharacterOfPosition(n.getStart()).line + 1}` : "");
    const visit = (n) => {
      if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isTemplateExpression(n)) {
        const head = ts.isTemplateExpression(n) ? n.head.text : n.text;
        if ((head.startsWith("/api/") || head.startsWith("/auth/")) && !ts.isImportDeclaration(n.parent)) {
          const m = methodAt(n);
          for (const r of routes(n)) out.add(`${m} ${clean(r)}${at(n)}`);
        }
      }
      // a fetch to an address computed at run time (a storage upload address, the shared hook's own fetch)
      if (ts.isCallExpression(n) && n.expression.getText() === "fetch" && n.arguments[0] && !ts.isStringLiteral(n.arguments[0]) && !ts.isTemplateExpression(n.arguments[0])) {
        const o = n.arguments[1]; const m = o && ts.isObjectLiteralExpression(o) ? prop(o, "method") : undefined;
        out.add(`FETCH ${m ? (literalMethod(m) ?? `{${m.getText()}}`) : "GET"} {${n.arguments[0].getText()}}${at(n)}`);
      }
      ts.forEachChild(n, visit);
    };
    visit(src);
  }
  return [...out].sort();
}

/** What `after` lacks of `before` and what it adds, each sorted. */
export function difference(before, after) {
  const a = new Set(after), b = new Set(before);
  return { removed: before.filter((x) => !a.has(x)), added: after.filter((x) => !b.has(x)) };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const now = inventory(APP, { sites: process.argv.includes("--sites") });
  const i = process.argv.indexOf("--check");
  if (i < 0) { process.stdout.write(now.join("\n") + "\n"); process.exit(0); }
  const before = readFileSync(process.argv[i + 1], "utf8").split("\n").filter(Boolean);
  const d = difference(before, now);
  for (const x of d.removed) console.log(`removed: ${x}`);
  for (const x of d.added) console.log(`added:   ${x}`);
  process.exit(d.removed.length || d.added.length ? 1 : 0);
}
