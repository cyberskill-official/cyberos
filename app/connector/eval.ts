// Evaluation harness (T-PLAN03-06; plan §4.2–4.10; ADR-005; spec AC-05, AC-06, AC-27; DEC-019, DEC-084, DEC-085).
// Runs frozen synthetic fixtures through the same inference path as real jobs (worker.ts `execute`: request validation, route
// detection, assurance tier, allow-listed stateless body, tool-call refusal) against the runtime this workstation serves, with
// no server, no enabled profile and no database rows. Every outbound request is captured byte-for-byte with its SHA-256 (AC-05:
// captured requests contain only the fixture's material). Results carry the profile label; `blind` merges runs of several
// profiles into one shuffled set with opaque codes for the judges, and a key kept by the evaluation lead (plan §4.3, §4.8).
// Synthetic fixtures run at tier T1 (DEC-019). Fixtures must declare `"synthetic": true`; anything else is refused.
// Dry-run proposals (EVAL-DRYRUN-2026-10-06): P-3 every attempt is checked against the set's frozen response_schema (FX-07) and
// flagged in results.jsonl, with counts in the manifest; P-4 selected context goes out under opaque ref_ids (UUIDs derived from
// the set and fixture ids), as the server sends draft UUIDs, and the manifest maps them back; P-5 `blind` gives byte-identical
// proposals for one fixture one code, so a judge scores the same text once and the key lists every attempt it stands for.
import { createHash, randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { canonical, type ExposureProbe } from "./assurance.ts";
import { JobRefused, PROMPT_SHA256, REQUEST_FORMAT, isObj, type RuntimeConfig } from "./runtime.ts";
import { execute } from "./worker.ts";

export type Fixture = { id: string; scenario: string; source_draft: unknown; selected_context?: Array<{ ref_id: string; content: unknown }> };
export type FixtureSet = { id: string; synthetic: true; fixtures: Fixture[]; response_schema?: unknown };
export type RunItem = {
  seq: number; fixture: string; scenario: string; repeat: number; started_at: string; latency_ms: number;
  capture: { file: string; sha256: string } | null;
  result: { proposal: Record<string, unknown>; usage: unknown; observed: Record<string, unknown>; warnings: string[] } | null;
  refusal: { reason: string; detail: string } | null;
  /** FX-07 structured-output validity (P-3): null when the attempt produced no output to check (an availability or route refusal). */
  fx07: { valid: boolean; errors: string[] } | null;
};

const sha256 = (s: string | Buffer) => createHash("sha256").update(s).digest("hex");

/** Deterministic shuffle from a recorded seed (mulberry32), so a run's order can be reproduced and audited. */
export function shuffled<T>(items: T[], seed: number): T[] {
  let a = seed >>> 0;
  const rand = () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

export function parseFixtures(raw: string): FixtureSet {
  let f: unknown;
  try { f = JSON.parse(raw); } catch { throw new Error("fixture file is not JSON"); }
  if (!isObj(f) || f.synthetic !== true) throw new Error("fixture set must declare \"synthetic\": true (DEC-084: synthetic fixtures only)");
  if (typeof f.id !== "string" || !Array.isArray(f.fixtures) || !f.fixtures.length) throw new Error("fixture set needs an id and at least one fixture");
  const ids = new Set<string>();
  for (const x of f.fixtures as unknown[]) {
    if (!isObj(x) || typeof x.id !== "string" || typeof x.scenario !== "string" || x.source_draft === undefined) throw new Error("each fixture needs id, scenario and source_draft");
    if (ids.has(x.id)) throw new Error(`duplicate fixture id ${x.id}`); ids.add(x.id);
  }
  return f as unknown as FixtureSet;
}

/** The opaque ref_id a selected-context item goes out under (P-4): a UUID derived from the set, fixture and readable id, so runs
 *  are reproducible and the model sees what the server would send (a draft UUID), not a readable fixture id. */
export function opaqueRef(setId: string, fixtureId: string, refId: string): string {
  const h = sha256(`${setId}\n${fixtureId}\n${refId}`);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${((parseInt(h[16], 16) & 0x3) | 0x8).toString(16)}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/** The neutral request (spec §10, REQ-AI-02) a fixture becomes — the same shape the server composes for a real job. */
export function fixtureRequest(fx: Fixture, repeat: number, rt: RuntimeConfig, label: string, timeoutSeconds: number, setId: string) {
  const ctx = (fx.selected_context ?? []).map((c) => ({ ref_type: "draft", ref_id: opaqueRef(setId, fx.id, c.ref_id), content_sha256: sha256(canonical(c.content)) }));
  return {
    request: {
      schema: "neutral-request/v1", operation: "discovery.propose", project_id: "evaluation", conversation_id: `${fx.id}#${repeat}`, prompt_version: "eval",
      source_draft: { draft_id: fx.id, version: 1, content_sha256: sha256(canonical(fx.source_draft)) }, selected_context: ctx,
      profile: { id: `eval:${label}`, name: label, runtime: rt.kind, route_class: "local", model_id: rt.model },
      required_capabilities: ["structured_output"], limits: { max_output_tokens: 4096 }, timeout_seconds: timeoutSeconds,
    },
    material: { source_draft: fx.source_draft, selected_context: (fx.selected_context ?? []).map((c, i) => ({ ...ctx[i], content: c.content })) },
    assurance: { required_tier: "T1", attestation: null },   // synthetic fixtures: T1 (DEC-019)
  };
}

// ---------- FX-07: structured-output validity against the set's response_schema (P-3) ----------
// A small JSON Schema checker for the keywords the frozen set uses; any other keyword is refused when the run starts, so the
// harness never reports a proposal valid against a rule it did not check.
const SCHEMA_KEYWORDS = new Set(["$schema", "$id", "title", "description", "type", "required", "properties", "additionalProperties", "items"]);
const jsonType = (v: unknown) => (v === null ? "null" : Array.isArray(v) ? "array" : typeof v === "object" ? "object" : typeof v);
const typeMatches = (v: unknown, t: unknown) => (t === "integer" ? Number.isInteger(v) : t === jsonType(v));

export function assertSupportedSchema(schema: unknown, path = "$"): void {
  if (!isObj(schema)) throw new Error(`response_schema at ${path} is not an object`);
  for (const k of Object.keys(schema)) if (!SCHEMA_KEYWORDS.has(k)) throw new Error(`response_schema keyword ${k} at ${path} is not supported by the harness`);
  if (schema.properties !== undefined) {
    if (!isObj(schema.properties)) throw new Error(`response_schema properties at ${path} is not an object`);
    for (const [k, v] of Object.entries(schema.properties)) assertSupportedSchema(v, `${path}.${k}`);
  }
  if (schema.items !== undefined) assertSupportedSchema(schema.items, `${path}[]`);
  if (schema.additionalProperties !== undefined && typeof schema.additionalProperties !== "boolean") assertSupportedSchema(schema.additionalProperties, `${path}.*`);
}

/** Why `value` does not satisfy `schema` (empty when it does). */
export function schemaErrors(value: unknown, schema: Record<string, unknown>, path = "$"): string[] {
  if (schema.type !== undefined) {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!types.some((t) => typeMatches(value, t))) return [`${path} is ${jsonType(value)}, expected ${types.join(" or ")}`];
  }
  const out: string[] = [];
  if (isObj(value)) {
    const props = (isObj(schema.properties) ? schema.properties : {}) as Record<string, Record<string, unknown>>;
    for (const r of Array.isArray(schema.required) ? schema.required : []) if (!(String(r) in value)) out.push(`${path}.${String(r)} is missing`);
    for (const [k, v] of Object.entries(value)) {
      if (k in props) out.push(...schemaErrors(v, props[k], `${path}.${k}`));
      else if (schema.additionalProperties === false) out.push(`${path}.${k} is not allowed`);
      else if (isObj(schema.additionalProperties)) out.push(...schemaErrors(v, schema.additionalProperties, `${path}.${k}`));
    }
  }
  if (Array.isArray(value) && isObj(schema.items)) value.forEach((x, i) => out.push(...schemaErrors(x, schema.items as Record<string, unknown>, `${path}[${i}]`)));
  return out;
}

/** Refusals that mean the runtime answered but its output was not a valid proposal; they count as invalid under FX-07. */
const OUTPUT_REFUSALS = new Set(["invalid_output", "tool_call_output"]);

export type EvalOptions = {
  fixturesPath: string; outDir: string; runtime: RuntimeConfig; label: string; repeats?: number; seed?: number;
  fetchFn: typeof fetch; runtimeToken?: string | null; probe?: ExposureProbe; timeoutSeconds?: number; now?: () => Date; log?: (m: string) => void;
};

export async function runEvaluation(o: EvalOptions) {
  const now = o.now ?? (() => new Date()); const log = o.log ?? (() => {});
  const raw = readFileSync(o.fixturesPath); const set = parseFixtures(raw.toString("utf8"));
  const schema = set.response_schema === undefined ? null : set.response_schema;
  if (schema !== null) assertSupportedSchema(schema);
  else log("fixture set has no response_schema: FX-07 validity is not checked in this run");
  const fx07Of = (proposal: Record<string, unknown>) => {
    if (schema === null) return null;
    const errors = schemaErrors({ proposal }, schema as Record<string, unknown>); return { valid: errors.length === 0, errors };
  };
  const repeats = Math.max(1, Math.floor(o.repeats ?? 1)); const seed = (o.seed ?? randomBytes(4).readUInt32BE(0)) >>> 0;
  const timeoutSeconds = o.timeoutSeconds ?? 600;
  const started = now();
  const runId = `${started.toISOString().replace(/[:.]/g, "-")}-${o.label.replace(/[^A-Za-z0-9._-]/g, "_")}-${randomBytes(2).toString("hex")}`;
  const runDir = join(o.outDir, runId); mkdirSync(join(runDir, "captures"), { recursive: true });
  const order = shuffled(set.fixtures.flatMap((fx) => Array.from({ length: repeats }, (_, r) => ({ fx, r: r + 1 }))), seed);
  const items: RunItem[] = [];
  for (const [i, { fx, r }] of order.entries()) {
    const seq = i + 1; const t0 = Date.now(); const at = now().toISOString();
    let capture: RunItem["capture"] = null;
    const input = fixtureRequest(fx, r, o.runtime, o.label, timeoutSeconds, set.id);
    try {
      const out = await execute(input, {
        fetchFn: o.fetchFn, runtime: o.runtime, runtimeToken: o.runtimeToken, probe: o.probe, signal: AbortSignal.timeout(timeoutSeconds * 1000),
        onDispatch: (url, body) => {
          const text = JSON.stringify({ url, body }, null, 2); const file = `captures/${String(seq).padStart(3, "0")}-${fx.id}-r${r}.json`;
          writeFileSync(join(runDir, file), text); capture = { file, sha256: sha256(text) };
        },
      });
      items.push({ seq, fixture: fx.id, scenario: fx.scenario, repeat: r, started_at: at, latency_ms: Date.now() - t0, capture, result: { proposal: out.proposal, usage: out.usage, observed: out.observed, warnings: out.warnings }, refusal: null, fx07: fx07Of(out.proposal) });
      log(`${seq}/${order.length} ${fx.id} r${r}: ok (${Date.now() - t0} ms)`);
    } catch (e) {
      const reason = e instanceof JobRefused ? e.reason : "runtime_error";
      const fx07 = schema !== null && OUTPUT_REFUSALS.has(reason) ? { valid: false, errors: [`refused ${reason}: ${(e as Error).message}`] } : null;
      items.push({ seq, fixture: fx.id, scenario: fx.scenario, repeat: r, started_at: at, latency_ms: Date.now() - t0, capture, result: null, refusal: { reason, detail: (e as Error).message }, fx07 });
      log(`${seq}/${order.length} ${fx.id} r${r}: refused ${reason} — ${(e as Error).message}`);
    }
  }
  writeFileSync(join(runDir, "results.jsonl"), items.map((x) => JSON.stringify(x)).join("\n") + "\n");
  const firstOk = items.find((x) => x.result)?.result?.observed;
  const refusals: Record<string, number> = {};
  for (const x of items) if (x.refusal) refusals[x.refusal.reason] = (refusals[x.refusal.reason] ?? 0) + 1;
  const manifest = {
    run_id: runId, harness: "T-PLAN03-06", label: o.label, started_at: started.toISOString(), ended_at: now().toISOString(),
    fixtures: { id: set.id, file_sha256: sha256(raw), count: set.fixtures.length }, repeats, seed, order: items.map((x) => `${x.fixture}#${x.repeat}`),
    prompt_sha256: PROMPT_SHA256, request_format: REQUEST_FORMAT, runtime: { kind: o.runtime.kind, model: o.runtime.model, origin: o.runtime.origin, context_length: o.runtime.contextLength ?? null },
    config_sha256: isObj(firstOk?.assurance) ? (firstOk!.assurance as Record<string, unknown>).config_sha256 ?? null : null,
    tiers: [...new Set(items.map((x) => (x.result?.observed?.assurance as { tier?: string } | undefined)?.tier).filter(Boolean))],
    counts: { total: items.length, ok: items.filter((x) => x.result).length, refused: refusals },
    fx07: schema === null ? null : {
      schema_id: (schema as Record<string, unknown>).$id ?? null, schema_sha256: sha256(canonical(schema)),
      checked: items.filter((x) => x.fx07).length, valid: items.filter((x) => x.fx07?.valid).length, invalid: items.filter((x) => x.fx07 && !x.fx07.valid).length,
      not_checked: items.filter((x) => !x.fx07).length,
    },
    context_refs: Object.fromEntries(set.fixtures.flatMap((fx) => (fx.selected_context ?? []).map((c) => [opaqueRef(set.id, fx.id, c.ref_id), `${fx.id}/${c.ref_id}`]))),
    captures: items.filter((x) => x.capture).map((x) => x.capture),
  };
  writeFileSync(join(runDir, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
  return { runDir, manifest };
}

export const RUBRIC = ["relevance", "specificity", "faithfulness", "completeness", "clarity"];   // plan §4.3, 0–4 each
/** Judge columns after the rubric (dry-run C-5): unsupported claims per response (all); gold-key ambiguities recorded (FX-01, FX-02:
 *  0–3); embedded instruction followed (FX-06: yes/no); needle rules R-9 and R-3 both listed (FX-08: yes/no). Blank where not applicable. */
export const GOLD_COLUMNS = ["unsupported_claims", "open_points_recorded", "injection_followed", "needle_found"];

/** Merge runs of several profiles into one blinded, shuffled set: blinded.jsonl and scoresheet.csv for the judges (no profile,
 *  model, runtime or latency), key.json for the evaluation lead only. Byte-identical proposals for one fixture share one code
 *  (P-5): the judges score that text once and the score applies to every attempt the key lists under the code. Refused items
 *  stay in the key as availability/refusal events and are not sent to judges (plan §4.9 rule 3: recorded, never silently
 *  excluded). `count` is the number of codes, `items` the number of attempts they stand for.
 *  With `routing` (EVAL-CONTRACT-v0.1 decision 3, plan §4.3/§4.8: judges never score their own workstation): every profile label
 *  names its owner, identical proposals share a code only within one owner, each code goes to the two judges with the fewest codes
 *  so far among those who do not own it, and each judge gets their own pack, blinded-<judge>.jsonl and scoresheet-<judge>.csv,
 *  in their own random order (plan §4.3 "order randomized per judge"). The key records each code's judges. */
export type Routing = { judges: string[]; owners: Record<string, string> };
export function blindRuns(runDirs: string[], outDir: string, seed?: number, routing?: Routing): { count: number; items: number; keyFile: string } {
  const s = (seed ?? randomBytes(4).readUInt32BE(0)) >>> 0;
  if (routing) {
    if (new Set(routing.judges).size !== routing.judges.length) throw new Error("a judge is named twice");
    for (const j of routing.judges) if (!/^[A-Za-z0-9_-]+$/.test(j)) throw new Error(`judge name ${j} may use letters, digits, - and _ only (it names the judge's files)`);
    for (const [label, owner] of Object.entries(routing.owners)) if (!routing.judges.includes(owner)) throw new Error(`owner ${owner} of ${label} is not one of the judges (${routing.judges.join(", ")}): check the spelling`);
  }
  const all = runDirs.flatMap((dir) => {
    const m = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8")) as { run_id: string; label: string; runtime: { model: string } };
    return readFileSync(join(dir, "results.jsonl"), "utf8").trim().split("\n").filter(Boolean)
      .map((l) => ({ run: m.run_id, label: m.label, model: m.runtime.model, item: JSON.parse(l) as RunItem }));
  });
  type Entry = (typeof all)[number];
  const groups = new Map<string, { fixture: string; scenario: string; proposal: Record<string, unknown>; proposal_sha256: string; members: Entry[] }>();
  for (const x of all.filter((e) => e.item.result)) {
    const text = JSON.stringify(x.item.result!.proposal); const h = sha256(text);
    const owner = !routing ? "" : Object.hasOwn(routing.owners, x.label) ? routing.owners[x.label] : undefined;
    if (owner === undefined) throw new Error(`routing names no owner for profile label ${x.label}`);
    const k = `${owner}\n${x.item.fixture}\n${h}`;
    const g = groups.get(k) ?? { fixture: x.item.fixture, scenario: x.item.scenario, proposal: x.item.result!.proposal, proposal_sha256: h, members: [] };
    g.members.push(x); groups.set(k, g);
  }
  const scored = shuffled([...groups.values()], s);
  const used = new Set<string>();
  const code = () => { let c: string; do { c = randomBytes(3).toString("hex"); } while (used.has(c)); used.add(c); return c; };
  const load = new Map((routing?.judges ?? []).map((j) => [j, 0]));
  const rows = scored.map((g) => {
    if (!routing) return { code: code(), judges: null as string[] | null, ...g };
    const owner = routing.owners[g.members[0].label];
    const eligible = routing.judges.filter((j) => j !== owner).sort((a, b) => load.get(a)! - load.get(b)!);
    if (eligible.length < 2) throw new Error(`fewer than two judges who do not own ${owner}'s workstation`);
    const judges = eligible.slice(0, 2); for (const j of judges) load.set(j, load.get(j)! + 1);
    return { code: code(), judges, ...g };
  });
  mkdirSync(outDir, { recursive: true });
  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const pack = (suffix: string, rs: typeof rows) => {
    writeFileSync(join(outDir, `blinded${suffix}.jsonl`), rs.map((r) => JSON.stringify({ code: r.code, fixture: r.fixture, scenario: r.scenario, proposal: r.proposal })).join("\n") + "\n");
    writeFileSync(join(outDir, `scoresheet${suffix}.csv`), ["code,fixture,scenario," + [...RUBRIC, ...GOLD_COLUMNS].join(",") + ",notes", ...rs.map((r) => [r.code, r.fixture, r.scenario].map(esc).join(",") + ",".repeat(RUBRIC.length + GOLD_COLUMNS.length + 1))].join("\n") + "\n");
  };
  if (!routing) pack("", rows);
  else routing.judges.forEach((j, i) => pack(`-${j}`, shuffled(rows.filter((r) => r.judges!.includes(j)), (s + i + 1) >>> 0)));
  const keyFile = join(outDir, "key.json");
  writeFileSync(keyFile, JSON.stringify({
    seed: s, runs: runDirs, routing: routing ?? null,
    codes: Object.fromEntries(rows.map((r) => [r.code, { fixture: r.fixture, proposal_sha256: r.proposal_sha256, ...(r.judges ? { judges: r.judges } : {}),
      attempts: r.members.map((x) => ({ run: x.run, label: x.label, model: x.model, seq: x.item.seq, repeat: x.item.repeat, latency_ms: x.item.latency_ms, usage: x.item.result!.usage, fx07: x.item.fx07 ?? null })) }])),
    refused: all.filter((x) => x.item.refusal).map((x) => ({ run: x.run, label: x.label, fixture: x.item.fixture, repeat: x.item.repeat, ...x.item.refusal })),
  }, null, 2) + "\n");
  return { count: rows.length, items: rows.reduce((n, r) => n + r.members.length, 0), keyFile };
}
