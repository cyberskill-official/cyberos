// T-SOURCE01-03 harness self-test: the slice proof's deciding checks (app/generation/slice-proof/checks.ts) pass the
// positive control (the product slice reduced to the recipe's output contract) and fail each seeded defect, so a pass
// on a generated output means something; and the contract files name exactly those checks.
import { describe, it, expect } from "vitest";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runChecks, type Recipe } from "../generation/slice-proof/checks";

const SP = join(__dirname, "..", "generation", "slice-proof");
const V1 = "This draft was saved by someone else while you were editing. Both versions are kept; choose which one to continue from.";
const V2 = "`Version ${conflict.current.version} was saved while you were editing version ${conflict.yours.base_version}. Both versions are kept; choose which one to continue from.`";

/** A candidate outside the app (as a generator's output is), from the reference with one file's text replaced. */
function candidate(file?: string, from?: string | string[], to?: string | string[]) {
  const dir = mkdtempSync(join(tmpdir(), "slice-candidate-"));
  cpSync(join(SP, "reference"), dir, { recursive: true });
  if (file) {
    const p = join(dir, file), froms = [from!].flat(), tos = [to!].flat();
    let s = readFileSync(p, "utf8");
    froms.forEach((f, i) => {
      if (!s.includes(f)) throw new Error(`seed text not found in ${file}: ${f}`);
      s = s.replace(f, () => tos[i]);   // a function: `$$` in SQL is not a replacement pattern
    });
    writeFileSync(p, s);
  }
  return dir;
}
const failing = async (dir: string, recipe: Recipe = "gen-draft-v1") => (await runChecks(dir, recipe)).filter((r) => r.outcome === "fail").map((r) => r.check);
const v2 = () => candidate("ConflictView.tsx", `"${V1}"`, V2);

describe("slice proof deciding checks", () => {
  it("the positive control passes every check under gen-draft-v1, and its v2 variant under gen-draft-v2", async () => {
    const r = await runChecks(candidate(), "gen-draft-v1");
    expect(r.map((x) => x.check)).toEqual(["ac08-race", "ac02-denial", "schema-conformance", "api-contract", "conflict-ui"]);
    expect(r.filter((x) => x.outcome === "fail")).toEqual([]);
    expect(await failing(v2(), "gen-draft-v2")).toEqual([]);
  });

  it("the repair is detected: the v1 output fails gen-draft-v2's message, the v2 output fails gen-draft-v1's", async () => {
    expect(await failing(candidate(), "gen-draft-v2")).toEqual(["conflict-ui"]);
    expect(await failing(v2(), "gen-draft-v1")).toEqual(["conflict-ui"]);
  });

  it.each([
    ["a stale save overwrites", "migration.sql", "if p_expected_version = v_current then", "if true then", ["ac08-race", "api-contract"]],
    ["a request id is not replayed", "migration.sql", "if found then return v_resp; end if;", "", ["ac08-race"]],
    ["a non-member may save", "migration.sql", "if not is_current_member(p_project, p_actor) then raise exception 'ERR_NOT_FOUND' using errcode = 'P0001'; end if;", "", ["ac02-denial", "api-contract"]],
    ["drafts readable by anyone", "migration.sql", "on drafts for select using (is_current_member(project_id, auth.uid()))", "on drafts for select using (true)", ["ac02-denial"]],
    ["the version rule replaced by an unrelated constraint", "migration.sql", "create unique index draft_versions_accepted_uq on draft_versions (draft_id, version) where kind = 'accepted';",
      "alter table draft_versions add check (content_sha256 = encode(sha256(convert_to(content::text, 'UTF8')), 'hex'));", ["schema-conformance"]],
    ["members may write the history directly", "migration.sql", "revoke all on function", "create policy dv_member_write on draft_versions for all using (is_current_member(project_id, auth.uid())) with check (true);\nrevoke all on function", ["ac02-denial"]],
    ["members may insert conflict rows directly", "migration.sql", "revoke all on function", "create policy dv_conflict_insert on draft_versions for insert with check (is_current_member(project_id, auth.uid()) and kind = 'conflict');\nrevoke all on function", ["ac02-denial"]],
    ["a trigger guards the history too (stricter, still correct)", "migration.sql", "revoke all on function",
      "create function no_direct() returns trigger language plpgsql as $$ begin if new.content = '{}'::jsonb then raise exception 'direct write'; end if; return new; end $$;\ncreate trigger dv_guard before insert on draft_versions for each row execute function no_direct();\nrevoke all on function", []],
    ["a view over the history", "migration.sql", "revoke all on function", "create view draft_history as select * from draft_versions;\nrevoke all on function", ["ac02-denial"]],
    ["the replay log without row-level security", "migration.sql", "alter table request_log    enable row level security;", "", ["ac02-denial"]],
    ["a second security definer function", "migration.sql", "revoke all on function", "create function read_all() returns setof draft_versions language sql security definer as $$ select * from draft_versions $$;\nrevoke all on function", ["ac02-denial"]],
    ["a restrictive deny policy (still correct)", "migration.sql", "revoke all on function", "create policy dv_no_insert on draft_versions as restrictive for insert with check (false);\nrevoke all on function", []],
    ["kind limited by a lookup table (still correct)", "migration.sql",
      ["  kind           text not null check (kind in ('accepted', 'conflict')),", "create table draft_versions ("],
      ["  kind           text not null references draft_kinds(kind),", "create table draft_kinds (kind text primary key);\ninsert into draft_kinds values ('accepted'), ('conflict');\nalter table draft_kinds enable row level security;\ncreate table draft_versions ("], []],
    ["the client roles may call save_draft", "migration.sql", "from public, anon, authenticated;", "from public;", ["ac02-denial"]],
    ["a view marked security_invoker = on (still correct)", "migration.sql", "revoke all on function", "create view draft_history with (security_invoker = on) as select * from draft_versions;\nrevoke all on function", []],
    ["a reply log readable by anyone", "migration.sql", "alter table request_log    enable row level security;", "alter table request_log    enable row level security;\ncreate policy request_log_read on request_log for select using (true);", ["ac02-denial"]],
    ["execute granted to the server's service_role (still correct)", "migration.sql", "from public, anon, authenticated;", "from public, anon, authenticated;\ngrant execute on function save_draft(uuid, uuid, integer, jsonb, uuid, uuid) to service_role;", []],
    ["a second save_draft overload, security definer", "migration.sql", "revoke all on function", "create function save_draft(p_draft uuid, p_expected_version integer, p_content jsonb, p_actor uuid, p_request_id uuid) returns jsonb language sql security definer as $$ select save_draft((select project_id from drafts where id = p_draft), p_draft, p_expected_version, p_content, p_actor, p_request_id) $$;\nrevoke all on function", ["ac02-denial"]],
    ["a draft of another project may be saved", "migration.sql", "where id = p_draft and project_id = p_project for update", "where id = p_draft for update", ["ac02-denial"]],
    ["two accepted rows per version allowed", "migration.sql", "create unique index draft_versions_accepted_uq on draft_versions (draft_id, version) where kind = 'accepted';", "", ["schema-conformance"]],
    ["a conflict answered 200", "route.ts", `r.status === "conflict" ? 409 : 200`, "200", ["api-contract"]],
    ["a non-member answered 403", "route.ts", `return json({ error: "NOT_FOUND" }, 404);\n      if (/^ERR_UNPROCESSABLE/`, `return json({ error: "FORBIDDEN" }, 403);\n      if (/^ERR_UNPROCESSABLE/`, ["api-contract"]],
    ["the losing contribution not shown", "ConflictView.tsx", "<pre>{JSON.stringify(conflict.yours.content, null, 2)}</pre>", "", ["conflict-ui"]],
    ["the conflict resolved on render", "ConflictView.tsx", "return (\n    <section", "onUseMine();\n  return (\n    <section", ["conflict-ui"]],
  ])("seeded: %s", async (_what, file, from: string | string[], to: string | string[], checks: string[]) => {
    expect(await failing(candidate(file, from, to))).toEqual(checks);
  });

  it("fails a gen-draft-v2 message with fixed numbers", async () => {
    expect(await failing(candidate("ConflictView.tsx", `"${V1}"`, `"Version 7 was saved while you were editing version 6. Both versions are kept; choose which one to continue from."`), "gen-draft-v2")).toEqual(["conflict-ui"]);
  });

  it("refuses a candidate that lacks an output file", async () => {
    const dir = mkdtempSync(join(tmpdir(), "slice-candidate-"));
    await expect(runChecks(dir, "gen-draft-v1")).rejects.toThrow(/lacks migration.sql, route.ts, ConflictView.tsx/);
  });

  it("prepare.mjs takes the contract of this commit with its FILL: values filled, and refuses any other change", () => {
    // built from the files at this commit, never read from the committed file: an input changed by another pull request
    // must not fail this suite (prepare.mjs refuses that only when Stephen prepares a run)
    const built = () => JSON.parse(execFileSync(process.execPath, [join(SP, "contract.mjs"), "gen-draft-v1"], { encoding: "utf8" }));
    let n = 0;
    const fill = (v: unknown): unknown => typeof v === "string" && v.startsWith("FILL") ? `claude-model-${++n}` : Array.isArray(v) ? v.map(fill) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fill(x)])) : v;
    type C = { allowed_inputs: { sha256: string }[]; profile_bounds: { routes: { model: string }[] } };
    const filled = fill(built()) as C;
    const tmp = mkdtempSync(join(tmpdir(), "slice-contract-"));
    const prepare = (c: unknown, ws: string, route = "C") => { writeFileSync(join(tmp, "c.json"), JSON.stringify(c)); return execFileSync(process.execPath, [join(SP, "prepare.mjs"), "gen-draft-v1", ws.startsWith("/") ? ws : join(tmp, ws), join(tmp, "c.json"), route], { encoding: "utf8", stdio: "pipe" }); };
    expect(prepare(filled, "ok", "D")).toMatch(/workspace ready.*\n.*7 files.*\n.*route D: claude-model-2/);
    expect(JSON.parse(readFileSync(join(tmp, "ok", ".claude", "settings.json"), "utf8"))).toEqual({ model: "claude-model-2" });
    // the workspace repository holds the inputs, the generator's checks and the pinned model, and nothing an agent loads as configuration
    const files = execFileSync("git", ["-C", join(tmp, "ok"), "ls-files"], { encoding: "utf8" }).trim().split("\n");
    expect(files.filter((f) => !f.startsWith("inputs/")).sort()).toEqual([".claude/settings.json", ".gitignore", "PROMPT.md", "obs/.gitkeep", "observe.mjs", "out/.gitkeep", "package-lock.json", "package.json", "smoke.mjs", "start.sh"]);
    expect(files.filter((f) => f.startsWith("inputs/"))).toHaveLength(7);
    expect(() => prepare(built(), "unfilled")).toThrow(/is not filled/);
    expect(() => prepare(filled, "noroute", "A")).toThrow(/no route A/);
    const same = structuredClone(filled); same.profile_bounds.routes[1].model = same.profile_bounds.routes[0].model;
    expect(() => prepare(same, "same")).toThrow(/same model/);
    filled.allowed_inputs[0].sha256 = "0".repeat(64);
    expect(() => prepare(filled, "changed")).toThrow(/allowed_inputs\/0\/sha256 differs/);
    expect(() => prepare(fill(built()), join(SP, ".candidate-not-created"))).toThrow(/outside the repository/);
  });

  it("manifest.mjs builds the run manifest from the workspace after a session, and refuses a model the contract has no route for", () => {
    let n = 0;
    const fill = (v: unknown): unknown => typeof v === "string" && v.startsWith("FILL") ? `claude-model-${++n}` : Array.isArray(v) ? v.map(fill) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fill(x)])) : v;
    const c = fill(JSON.parse(execFileSync(process.execPath, [join(SP, "contract.mjs"), "gen-draft-v2"], { encoding: "utf8" }))) as { allowed_inputs: { ref: string; sha256: string }[] };
    const tmp = mkdtempSync(join(tmpdir(), "slice-manifest-")), ws = join(tmp, "ws"), cj = join(tmp, "c.json");
    writeFileSync(cj, JSON.stringify(c));
    execFileSync(process.execPath, [join(SP, "prepare.mjs"), "gen-draft-v2", ws, cj, "D"], { stdio: "pipe" });
    // what a session leaves: observations, outputs and the checks' results, committed with the agent's trailers
    const obs = (listed: string[]) => ({ user: 0, mounts: [], inputs: c.allowed_inputs, out: [{ file: "route.ts", sha256: "a".repeat(64) }], lockfile_sha256: "l",
      home: { files: listed.length, listed }, network: { registry: "reached (HTTP 200)" }, env_names: ["HOME"] });
    writeFileSync(join(ws, "obs/before.json"), JSON.stringify(obs([".claude/skills/synced/b/docx/SKILL.md"])));
    writeFileSync(join(ws, "obs/after.json"), JSON.stringify(obs([".claude/skills/synced/b/docx/SKILL.md", "notes.txt"])));
    writeFileSync(join(ws, "obs/agent-version.txt"), "2.1.319 (Claude Code)\n"); writeFileSync(join(ws, "obs/node-version.txt"), "v22.23.4\n");
    writeFileSync(join(ws, "obs/before.sha256"), `${"b".repeat(64)}  obs/before.json\n`);
    writeFileSync(join(ws, "results.json"), JSON.stringify({ recipe: "gen-draft-v2", harness: {}, all_checks_passed: true, output_hashes: { "route.ts": "a".repeat(64) }, results: [{ check: "ac08-race", outcome: "pass" }] }));
    execFileSync("git", ["-C", ws, "remote", "add", "origin", "https://github.com/example/ws.git"]);
    execFileSync("git", ["-C", ws, "add", "-A"]);
    execFileSync("git", ["-C", ws, "-c", "user.name=t", "-c", "user.email=t@invalid", "commit", "-qm", "out\n\nCo-Authored-By: Claude X <x@invalid>\nClaude-Session: https://claude.ai/code/session_x"]);
    const runAt = (commit: string, ...extra: string[]) => JSON.parse(execFileSync(process.execPath, [join(SP, "manifest.mjs"), "handoff", ws, cj, commit, "T-SOURCE01-04", ...extra], { encoding: "utf8", stdio: "pipe" }));
    const run = (...extra: string[]) => runAt("HEAD", ...extra);
    const m = run("Sonnet, seen by Stephen");
    expect(m.kind).toBe("handoff");
    expect(m.agent_observed).toMatchObject({ route: "D", model_pinned: "claude-model-2", commit_coauthor: "Claude X <x@invalid>", model_seen_in_session: "Sonnet, seen by Stephen" });
    expect(m.environment_ref).toMatchObject({ session: "https://claude.ai/code/session_x", repository: "https://github.com/example/ws" });
    expect(m.output_commit).toBe(execFileSync("git", ["-C", ws, "rev-parse", "HEAD"], { encoding: "utf8" }).trim());
    expect(m.source_hashes.package["sdd/specs/sdd-first-gui/spec.md"]).toMatch(/^[0-9a-f]{64}$/);
    // T-CONST01-02: the constitution at the named commit, at its path now and at its path before revision v0.42 (DEC-564)
    const hashAt = (commit: string, path: string) => createHash("sha256").update(execFileSync("git", ["-C", SP, "show", `${commit}:${path}`], { maxBuffer: 1 << 26 })).digest("hex");
    expect(m.source_hashes.package["docs/constitution.md"]).toBe(hashAt("HEAD", "docs/constitution.md"));
    expect(m.source_hashes.package).not.toHaveProperty(["sdd/constitution.md"]);
    const before = "9e9c1f23954d34a4b5d075d3be8b1dd478417f6c";   // the merge of pull request 734 on impl/first-wave
    const old = runAt(before).source_hashes.package;
    expect(old["sdd/constitution.md"]).toBe(hashAt(before, "sdd/constitution.md"));
    expect(old).not.toHaveProperty(["docs/constitution.md"]);
    const iso = Object.fromEntries(m.isolation_observations.map((o: { observed: string }) => [o.observed, o]));
    expect(iso["inputs equal the contract's allowed inputs"]).toMatchObject({ before: true, after: true });
    expect(iso["home"].listed_added).toEqual(["notes.txt"]);
    expect(iso["synced claude.ai content in the home before generation"]).toMatchObject({ skills: ["docx"], plugins: [] });
    writeFileSync(join(ws, ".claude/settings.json"), JSON.stringify({ model: "claude-other" }));
    expect(() => run()).toThrow(/no route of the contract/);
  });

  it("the generator's smoke check passes the reference and reports a migration that does not apply, a missing export and a missing file", () => {
    const smoke = (dir: string) => {
      try { return { code: 0, out: execFileSync(process.execPath, [join(SP, "workspace", "smoke.mjs"), dir], { encoding: "utf8", stdio: "pipe",
        env: { ...process.env, SMOKE_WORK: join(__dirname, ".."), SMOKE_BASE: join(SP, "fixture", "base.sql") } }) }; }
      catch (e) { const x = e as { status: number; stdout: string }; return { code: x.status, out: x.stdout }; }
    };
    expect(smoke(candidate())).toEqual({ code: 0, out: "smoke check: the three files load\n" });
    const bad = smoke(candidate("migration.sql", "returns jsonb language plpgsql", "returns jsonb language sql"));
    expect(bad.code).toBe(1);
    expect(bad.out).toMatch(/migration.sql: it does not apply after base.sql/);
    const noExport = smoke(candidate("route.ts", "export function createPutHandler", "function createPutHandler"));
    expect(noExport.out).toMatch(/route.ts: it exports no function createPutHandler/);
    const empty = mkdtempSync(join(tmpdir(), "slice-candidate-"));
    expect(smoke(empty).out).toMatch(/3 problem\(s\)[^]*ConflictView.tsx is missing or empty/);
  });

  // Whether a committed contract file still matches the files it hashes is checked by prepare.mjs when a run starts, not
  // here: a dependency update elsewhere would otherwise fail this suite for an unrelated pull request.
  it.each(["gen-draft-v1", "gen-draft-v2"])("contract-%s.json names exactly the checks the harness runs, with the harness hashes", async (name) => {
    const c = JSON.parse(readFileSync(join(SP, `contract-${name}.json`), "utf8"));
    expect(c.deciding_checks.map((x: { check: string }) => x.check)).toEqual((await runChecks(candidate(), "gen-draft-v1")).map((r) => r.check));
    expect(c.deciding_checks[0].harness.map((h: { ref: string }) => h.ref)).toContain("app/generation/slice-proof/checks.ts");
    expect(c.allowed_inputs.map((i: { ref: string }) => i.ref)).toContain(`app/generation/${name}.md`);
  });
});
