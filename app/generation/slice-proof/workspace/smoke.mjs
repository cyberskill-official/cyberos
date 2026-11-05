// The generator's own smoke check (contract r3), run by the coding CLI inside the sealed workspace after each edit
// (Aider: --test-cmd with --auto-test). It answers one question, "do the three files load?": the migration applies after
// base.sql and save_draft runs once on a member's draft; route.ts and ConflictView.tsx compile, export what the recipe
// names and run once. What a call answers is never judged here; the deciding checks, outside the workspace, judge
// behaviour. Errors are printed for the CLI to hand back to the model; exit 1 when there is one. It runs the output's code,
// so the guide calls it under `timeout` with node's full path (a candidate cannot hang the CLI or shadow node on PATH).
//   /usr/bin/timeout -k 10 120 /usr/local/bin/node /usr/local/lib/slice-smoke/smoke.mjs [out directory, default /work/out]
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const out = process.argv[2] ?? "/work/out";
const work = process.env.SMOKE_WORK ?? "/work";   // the folder holding node_modules (the pinned dependencies)
const base = process.env.SMOKE_BASE ?? "/work/inputs/app/generation/slice-proof/fixture/base.sql";
const require = createRequire(join(work, "package.json"));
const { Request, Response } = globalThis;
const exit = process.exit.bind(process);
process.exit = (code) => { throw new Error(`the output called process.exit(${code})`); };   // an import must not end the check
const ts = require("typescript");
const errors = [];
const step = async (what, fn) => { try { await fn(); } catch (e) { errors.push(`${what}: ${e?.message ?? e}`); } };
const read = (f) => {
  const p = join(out, f), s = existsSync(p) ? readFileSync(p, "utf8") : "";
  if (!s.trim()) throw new Error(`${f} is missing or empty in ${out}`);
  return s;
};

// What the platform provides (base.sql's header): the auth schema with auth.uid(), and the client roles; the same setup
// as the deciding checks' platform shim, which the generator never sees.
const PLATFORM = `
  create schema auth;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create role authenticated nologin; create role anon nologin; create role service_role nologin bypassrls;`;
const U = "00000000-0000-4000-8000-00000000005a", P = "00000000-0000-4000-8000-00000000005b";

await step("migration.sql", async () => {
  const sql = read("migration.sql");
  const { PGlite } = await import(pathToFileURL(join(work, "node_modules/@electric-sql/pglite/dist/index.js")).href);
  const db = new PGlite();
  await db.exec(PLATFORM);
  await db.exec(readFileSync(base, "utf8"));
  try { await db.exec(sql); } catch (e) { throw new Error(`it does not apply after base.sql: ${e.message}`, { cause: e }); }
  await db.exec(`insert into users (id, email, admitted_at) values ('${U}', 'smoke@example.org', now());
    insert into projects (id, name, created_by) values ('${P}', 'Smoke', '${U}');
    insert into memberships (project_id, user_id) values ('${P}', '${U}');`);
  let draft;
  try { draft = (await db.query(`insert into drafts (project_id, created_by) values ($1, $2) returning id`, [P, U])).rows[0].id; }
  catch (e) { throw new Error(`a drafts row with only project_id and created_by is refused: ${e.message}`, { cause: e }); }
  try { await db.query(`select save_draft($1, $2, 0, $3::jsonb, $4, gen_random_uuid())`, [P, draft, JSON.stringify({ title: "smoke" }), U]); }
  catch (e) { throw new Error(`save_draft on a current member's new draft raised: ${e.message}`, { cause: e }); }
  await db.close();
});

/** Compiles one output file to JavaScript beside the dependencies and imports it. */
async function load(f) {
  const js = ts.transpileModule(read(f), { fileName: f, reportDiagnostics: true,
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } });
  const syntax = (js.diagnostics ?? []).map((d) => ts.flattenDiagnosticMessageText(d.messageText, "\n"));
  if (syntax.length) throw new Error(`it does not compile: ${syntax.join("; ")}`);
  const dir = join(work, ".smoke"); mkdirSync(dir, { recursive: true });
  const file = join(dir, `${f}.${process.pid}.mjs`); writeFileSync(file, js.outputText);
  try { return await import(pathToFileURL(file).href); } finally { rmSync(file, { force: true }); }
}

await step("route.ts", async () => {
  const mod = await load("route.ts");
  if (typeof mod.createPutHandler !== "function") throw new Error("it exports no function createPutHandler");
  const handler = mod.createPutHandler({ currentUserId: async () => U, saveDraft: async () => ({ status: "saved", version: 1 }) });
  if (typeof handler !== "function") throw new Error("createPutHandler(deps) does not return a function");
  const req = new Request("http://localhost/api/v1/projects/p/drafts/d", { method: "PUT", headers: { "content-type": "application/json" },
    body: JSON.stringify({ expectedVersion: 0, content: { title: "smoke" }, requestId: "00000000-0000-4000-8000-00000000005c" }) });
  const res = await handler(req, { params: Promise.resolve({ projectId: P, draftId: "00000000-0000-4000-8000-00000000005d" }) });
  if (!(res instanceof Response)) throw new Error("the handler did not resolve to a Response");
});

await step("ConflictView.tsx", async () => {
  const mod = await load("ConflictView.tsx");
  if (typeof mod.default !== "function") throw new Error("its default export is not a component function");
  const { createElement } = require("react");
  const { renderToStaticMarkup } = require("react-dom/server");
  renderToStaticMarkup(createElement(mod.default, { conflict: { current: { version: 2, content: { title: "a" } },
    yours: { base_version: 1, content: { title: "b" } } }, onKeepCurrent() {}, onUseMine() {} }));
});

if (errors.length) console.log(`smoke check: ${errors.length} problem(s)\n- ${errors.join("\n- ")}`);
else console.log("smoke check: the three files load");
exit(errors.length ? 1 : 0);   // a timer or open handle the output left behind must not keep the check running
