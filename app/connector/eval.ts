// Evaluation harness (T-PLAN03-06; plan §4.2–4.10; ADR-005; spec AC-05, AC-06, AC-27; DEC-019, DEC-084, DEC-085).
// Runs frozen synthetic fixtures through the same inference path as real jobs (worker.ts `execute`: request validation, route
// detection, assurance tier, allow-listed stateless body, tool-call refusal) against the runtime this workstation serves, with
// no server, no enabled profile and no database rows. Every outbound request is captured byte-for-byte with its SHA-256 (AC-05:
// captured requests contain only the fixture's material). Results carry the profile label; `blind` merges runs of several
// profiles into one shuffled set with opaque codes for the judges, and a key kept by the evaluation lead (plan §4.3, §4.8).
// Synthetic fixtures run at tier T1 (DEC-019). Fixtures must declare `"synthetic": true`; anything else is refused.
import { createHash, randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { canonical, type ExposureProbe } from "./assurance.ts";
import { JobRefused, PROMPT_SHA256, isObj, type RuntimeConfig } from "./runtime.ts";
import { execute } from "./worker.ts";

export type Fixture = { id: string; scenario: string; source_draft: unknown; selected_context?: Array<{ ref_id: string; content: unknown }> };
export type FixtureSet = { id: string; synthetic: true; fixtures: Fixture[] };
export type RunItem = {
  seq: number; fixture: string; scenario: string; repeat: number; started_at: string; latency_ms: number;
  capture: { file: string; sha256: string } | null;
  result: { proposal: Record<string, unknown>; usage: unknown; observed: Record<string, unknown>; warnings: string[] } | null;
  refusal: { reason: string; detail: string } | null;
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

/** The neutral request (spec §10, REQ-AI-02) a fixture becomes — the same shape the server composes for a real job. */
export function fixtureRequest(fx: Fixture, repeat: number, rt: RuntimeConfig, label: string, timeoutSeconds: number) {
  const ctx = (fx.selected_context ?? []).map((c) => ({ ref_type: "draft", ref_id: c.ref_id, content_sha256: sha256(canonical(c.content)) }));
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

export type EvalOptions = {
  fixturesPath: string; outDir: string; runtime: RuntimeConfig; label: string; repeats?: number; seed?: number;
  fetchFn: typeof fetch; runtimeToken?: string | null; probe?: ExposureProbe; timeoutSeconds?: number; now?: () => Date; log?: (m: string) => void;
};

export async function runEvaluation(o: EvalOptions) {
  const now = o.now ?? (() => new Date()); const log = o.log ?? (() => {});
  const raw = readFileSync(o.fixturesPath); const set = parseFixtures(raw.toString("utf8"));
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
    const input = fixtureRequest(fx, r, o.runtime, o.label, timeoutSeconds);
    try {
      const out = await execute(input, {
        fetchFn: o.fetchFn, runtime: o.runtime, runtimeToken: o.runtimeToken, probe: o.probe, signal: AbortSignal.timeout(timeoutSeconds * 1000),
        onDispatch: (url, body) => {
          const text = JSON.stringify({ url, body }, null, 2); const file = `captures/${String(seq).padStart(3, "0")}-${fx.id}-r${r}.json`;
          writeFileSync(join(runDir, file), text); capture = { file, sha256: sha256(text) };
        },
      });
      items.push({ seq, fixture: fx.id, scenario: fx.scenario, repeat: r, started_at: at, latency_ms: Date.now() - t0, capture, result: { proposal: out.proposal, usage: out.usage, observed: out.observed, warnings: out.warnings }, refusal: null });
      log(`${seq}/${order.length} ${fx.id} r${r}: ok (${Date.now() - t0} ms)`);
    } catch (e) {
      const reason = e instanceof JobRefused ? e.reason : "runtime_error";
      items.push({ seq, fixture: fx.id, scenario: fx.scenario, repeat: r, started_at: at, latency_ms: Date.now() - t0, capture, result: null, refusal: { reason, detail: (e as Error).message } });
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
    prompt_sha256: PROMPT_SHA256, runtime: { kind: o.runtime.kind, model: o.runtime.model, origin: o.runtime.origin, context_length: o.runtime.contextLength ?? null },
    config_sha256: isObj(firstOk?.assurance) ? (firstOk!.assurance as Record<string, unknown>).config_sha256 ?? null : null,
    tiers: [...new Set(items.map((x) => (x.result?.observed?.assurance as { tier?: string } | undefined)?.tier).filter(Boolean))],
    counts: { total: items.length, ok: items.filter((x) => x.result).length, refused: refusals },
    captures: items.filter((x) => x.capture).map((x) => x.capture),
  };
  writeFileSync(join(runDir, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
  return { runDir, manifest };
}

const RUBRIC = ["relevance", "specificity", "faithfulness", "completeness", "clarity"];   // plan §4.3, 0–4 each

/** Merge runs of several profiles into one blinded, shuffled set: blinded.jsonl and scoresheet.csv for the judges (no profile,
 *  model, runtime or latency), key.json for the evaluation lead only. Refused items stay in the key as availability/refusal
 *  events and are not sent to judges (plan §4.9 rule 3: recorded, never silently excluded). */
export function blindRuns(runDirs: string[], outDir: string, seed?: number): { count: number; keyFile: string } {
  const s = (seed ?? randomBytes(4).readUInt32BE(0)) >>> 0;
  const all = runDirs.flatMap((dir) => {
    const m = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8")) as { run_id: string; label: string; runtime: { model: string } };
    return readFileSync(join(dir, "results.jsonl"), "utf8").trim().split("\n").filter(Boolean)
      .map((l) => ({ run: m.run_id, label: m.label, model: m.runtime.model, item: JSON.parse(l) as RunItem }));
  });
  const scored = shuffled(all.filter((x) => x.item.result), s);
  const used = new Set<string>();
  const code = () => { let c: string; do { c = randomBytes(3).toString("hex"); } while (used.has(c)); used.add(c); return c; };
  const rows = scored.map((x) => ({ code: code(), ...x }));
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, "blinded.jsonl"), rows.map((r) => JSON.stringify({ code: r.code, fixture: r.item.fixture, scenario: r.item.scenario, proposal: r.item.result!.proposal })).join("\n") + "\n");
  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
  writeFileSync(join(outDir, "scoresheet.csv"), ["code,fixture,scenario," + RUBRIC.join(",") + ",unsupported_claims,notes", ...rows.map((r) => [r.code, r.item.fixture, r.item.scenario].map(esc).join(",") + ",".repeat(RUBRIC.length + 2))].join("\n") + "\n");
  const keyFile = join(outDir, "key.json");
  writeFileSync(keyFile, JSON.stringify({
    seed: s, runs: runDirs,
    codes: Object.fromEntries(rows.map((r) => [r.code, { run: r.run, label: r.label, model: r.model, seq: r.item.seq, fixture: r.item.fixture, repeat: r.item.repeat, latency_ms: r.item.latency_ms, usage: r.item.result!.usage }])),
    refused: all.filter((x) => x.item.refusal).map((x) => ({ run: x.run, label: x.label, fixture: x.item.fixture, repeat: x.item.repeat, ...x.item.refusal })),
  }, null, 2) + "\n");
  return { count: rows.length, keyFile };
}
