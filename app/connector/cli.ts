// CyberOS SDD workstation connector (T-AIPORT01-02; architecture §7; ADR-003). Inference only: it claims jobs for its paired
// user, calls the one configured loopback runtime, and returns editable proposals. No filesystem, shell or agent access.
//
//   node connector/cli.ts pair <one-time code>   exchange the code from the GUI for a device token (kept in the OS keychain)
//   node connector/cli.ts run [--once]           poll for jobs (--once: claim at most one job, then exit)
//   node connector/cli.ts forget                 remove the local token (revoke the device in the GUI to end it server-side)
//   node connector/cli.ts runtime-token          read the runtime's own API token (LM Studio) from stdin into the protected store
//   node connector/cli.ts credential             read an agent identity's service credential from stdin into the protected store, in
//                                                place of a device token (T-GOD02-05)
//   node connector/cli.ts queue [--session <id>] propose one queue_inference GOD act for the request the configuration names; with
//                                                --session, the direction token the person gave is read from stdin (never argv)
//   node connector/cli.ts inspect                detect the runtime and model, label the assurance tier this workstation can
//                                                show now, and print the configuration digest an attestation binds to
//   node connector/cli.ts eval <fixtures.json> <out dir> [--label L] [--repeats N] [--seed S]
//                                                evaluation harness (T-PLAN03-06): synthetic fixtures through the job path,
//                                                requests captured, results per profile; no server, no database
//   node connector/cli.ts blind <out dir> <run dir> [<run dir> …] [--seed S] [--judges A,B,X --owner <label>=<judge> …]
//                                                merge runs into a blinded set for the judges plus the lead's key
//   node connector/cli.ts score <key.json> <judge-a.csv> <judge-b.csv> <fixtures.json> <report.json> [--adjudication F] [--thresholds F]
//                                                (routed key: score <key.json> <fixtures.json> <report.json> --judge NAME=FILE …)
//                                                score the judges' sheets against the key, runs and captures (T-PLAN03-08);
//                                                with the contract's thresholds file, the hard-gate verdict per profile label
//
// Configuration: $CYBEROS_CONNECTOR_CONFIG or ~/.config/cyberos-connector/config.json (see config.ts). Node 22.18+ (type stripping).
// The connector listens on nothing: every call is outbound, to the server or to the loopback runtime.
import { randomUUID } from "node:crypto";
import { configPath, loadConfig } from "./config.ts";
import { SERVICE_CREDENTIAL_RE, deviceAccount, platformStore, runtimeAccount } from "./credentials.ts";
import { adapterFor } from "./adapters.ts";
import { runtimeFetch } from "./runtime.ts";
import { assess, configDigest, probeExposure } from "./assurance.ts";
import { DeviceRefused, QUEUE_UNATTESTED_CODE, queueAct, serverClient } from "./server.ts";
import { pollLoop, runJob, stopOnSignals } from "./worker.ts";
import { blindRuns, runEvaluation } from "./eval.ts";
import { scoreEvaluation } from "./eval-score.ts";

const flag = (argv: string[], name: string) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; };
const flags = (argv: string[], name: string) => argv.flatMap((a, i) => (a === name && argv[i + 1] !== undefined ? [argv[i + 1]] : []));
/** NAME=VALUE pairs of a repeatable flag (--owner label=judge, --judge name=file). */
const pairsOf = (argv: string[], name: string) => Object.fromEntries(flags(argv, name).map((p) => { const i = p.indexOf("="); if (i < 1) throw new Error(`${name} needs NAME=VALUE`); return [p.slice(0, i), p.slice(i + 1)]; }));
const positional = (argv: string[]) => argv.filter((a, i) => !a.startsWith("--") && !(i > 0 && argv[i - 1].startsWith("--")));

async function main(argv: string[]): Promise<number> {
  const [cmd, arg] = argv;
  if (cmd === "blind") {   // works on files only: no configuration, keychain or runtime needed
    const [, out, ...runs] = positional(argv);
    if (!out || !runs.length) { console.error("usage: blind <out dir> <run dir> [<run dir> …] [--seed S]"); return 2; }
    const seed = flag(argv, "--seed"); const judges = flag(argv, "--judges");
    const routing = judges ? { judges: judges.split(",").map((j) => j.trim()).filter(Boolean), owners: pairsOf(argv, "--owner") } : undefined;
    const r = blindRuns(runs, out, seed ? Number(seed) : undefined, routing);
    console.log(`[connector] ${r.count} blinded items (${r.items} attempts; identical proposals share a code) written to ${out}; keep ${r.keyFile} away from the judges`);
    return 0;
  }
  if (cmd === "score") {   // files only, like blind
    const named = pairsOf(argv, "--judge"); const routed = Object.keys(named).length > 0;
    const p = positional(argv); const [keyFile, judgeA, judgeB, fixturesPath, outFile] = routed ? [p[1], undefined, undefined, p[2], p[3]] : p.slice(1);
    if (!outFile || !fixturesPath) { console.error("usage: score <key.json> <judge-a.csv> <judge-b.csv> <fixtures.json> <report.json> | score <key.json> <fixtures.json> <report.json> --judge NAME=FILE … [--adjudication F] [--thresholds F]"); return 2; }
    const r = scoreEvaluation({ keyFile, judgeA, judgeB, judgeSheets: routed ? named : undefined, fixturesPath, outFile, adjudication: flag(argv, "--adjudication"), thresholdsPath: flag(argv, "--thresholds") });
    for (const p of r.profiles) console.log(`[connector] ${p.label}: ${p.verdict ? `eligible ${p.verdict.eligible}; failed ${p.verdict.failed.join(" ") || "none"}; undecided ${p.verdict.undecided.join(" ") || "none"}` : "no thresholds given"}`);
    console.log(`[connector] ${r.pending_adjudication.length} item(s) wait for the adjudicator; report written to ${outFile}`);
    return r.pending_adjudication.length ? 3 : 0;
  }
  const cfg = loadConfig();
  const store = platformStore();
  const account = deviceAccount(cfg.server, cfg.deviceName);   // one keychain entry per paired device
  const server = serverClient(cfg.server, () => store.get(account));
  const log = (m: string) => console.log(`[connector] ${m}`);
  if (cmd === "pair") {
    if (!arg) { console.error("usage: pair <one-time code>"); return 2; }
    const r = await server.pair(arg.trim().toUpperCase(), cfg.deviceName);
    await store.set(account, r.device_token);      // never printed
    log(`paired device ${r.device_id} (${cfg.deviceName}) with ${cfg.server}; token stored in the protected store`);
    return 0;
  }
  if (cmd === "forget") { await store.remove(account); log("local device token removed; revoke the device in the GUI as well"); return 0; }
  if (cmd === "runtime-token") {
    const chunks: Buffer[] = []; for await (const c of process.stdin) chunks.push(c as Buffer);
    await store.set(runtimeAccount(cfg.runtime.origin), Buffer.concat(chunks).toString("utf8").trim());   // never printed
    log(`runtime API token for ${cfg.runtime.origin} stored in the protected store`);
    return 0;
  }
  const stdinText = async () => { const chunks: Buffer[] = []; for await (const c of process.stdin) chunks.push(c as Buffer); return Buffer.concat(chunks).toString("utf8").trim(); };
  if (cmd === "credential") {
    const credential = await stdinText();
    if (!SERVICE_CREDENTIAL_RE.test(credential)) { console.error("refusing to store a value that is not a service credential"); return 2; }
    await store.set(account, credential);          // never printed
    log(`service credential stored in the protected store for ${cfg.server}, in place of a device token`);
    return 0;
  }
  if (cmd === "queue") {
    if (!cfg.request) { console.error("usage: queue [--session <id>]: the configuration names no request (request.conversation, profile, operation, promptVersion)"); return 2; }
    const i = argv.indexOf("--session"); const sessionId = i >= 0 ? argv[i + 1] : undefined;
    if (i >= 0 && !sessionId) { console.error("usage: queue [--session <id>]"); return 2; }
    const token = sessionId ? await stdinText() : undefined;   // the direction token: never on the command line, never printed
    if (sessionId && !token) { console.error("queue --session reads the direction token from stdin; none was given"); return 2; }
    const r = await queueAct(server, cfg.request, randomUUID(), sessionId && token ? { token, sessionId } : undefined);
    log(r.status === "applied" ? `GOD act ${r.act_id} applied: job ${r.result?.job_id ?? "none"} ${r.result?.status ?? ""}`.trim()
      : `GOD act ${r.act_id} proposed; it waits for the approval of the person directing this session (statement ${r.statement_sha256})`);
    if (r.ruleCodes.includes(QUEUE_UNATTESTED_CODE)) {
      log(`${r.status === "applied" ? "" : "When the act is applied: "}The job needs an attested workstation. No attestation covers this identity. No connector claims the job. It waits, then expires.`);
    }
    return 0;
  }
  const runtimeToken = () => (cfg.runtime.kind === "lmstudio" ? store.get(runtimeAccount(cfg.runtime.origin)) : Promise.resolve(null));
  if (cmd === "inspect") {
    const det = await adapterFor(cfg.runtime.kind).detect({ fetchFn: runtimeFetch, rt: cfg.runtime, token: await runtimeToken(), signal: AbortSignal.timeout(15_000) });
    const a = assess(cfg.runtime, det, await probeExposure(Number(new URL(cfg.runtime.origin).port)), "T2", null);
    console.log(JSON.stringify({ detection: det, configuration: configDigest(cfg.runtime, det).config, config_sha256: a.config_sha256, tier_without_attestation: a.tier, failed_checks: a.failed }, null, 2));
    return a.failed.length ? 1 : 0;
  }
  if (cmd === "eval") {
    const [, fixtures, out] = positional(argv);
    if (!fixtures || !out) { console.error("usage: eval <fixtures.json> <out dir> [--label L] [--repeats N] [--seed S]"); return 2; }
    const seed = flag(argv, "--seed");
    const r = await runEvaluation({ fixturesPath: fixtures, outDir: out, runtime: cfg.runtime, label: flag(argv, "--label") ?? `${cfg.runtime.kind}:${cfg.runtime.model}`,
      repeats: Number(flag(argv, "--repeats") ?? 1), seed: seed ? Number(seed) : undefined, fetchFn: runtimeFetch, runtimeToken: await runtimeToken(), log });
    console.log(JSON.stringify(r.manifest.counts));
    log(`run written to ${r.runDir}`);
    return 0;
  }
  if (cmd === "run") {
    const deps = { server, runtime: cfg.runtime, fetchFn: runtimeFetch, log, runtimeToken: await runtimeToken() };
    log(`serving ${cfg.runtime.kind} model ${cfg.runtime.model} at ${cfg.runtime.origin} for ${cfg.server} (config ${configPath()})`);
    if (argv.includes("--once")) {
      const c = await server.claim();
      if (c.status !== "claimed") { log(`no job (${c.status})`); return 0; }
      const o = await runJob(c, deps); log(JSON.stringify(o)); return o.kind === "stored" ? 0 : 1;
    }
    await pollLoop({ ...deps, stop: stopOnSignals(log) });   // only here: `run --once` keeps Node's own Ctrl-C
    return 0;
  }
  console.error("usage: pair <code> | run [--once] | forget | runtime-token | credential | queue [--session <id>] | inspect | eval <fixtures> <out> | blind <out> <runs...> | score <key> <a.csv> <b.csv> <fixtures> <report>"); return 2;
}

main(process.argv.slice(2)).then((code) => process.exit(code), (e: unknown) => {
  console.error(`[connector] ${e instanceof DeviceRefused ? "device refused: " : ""}${(e as Error).message}`);
  process.exit(1);
});
