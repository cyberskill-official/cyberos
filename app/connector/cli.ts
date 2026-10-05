// CyberOS SDD workstation connector (T-AIPORT01-02; architecture §7; ADR-003). Inference only: it claims jobs for its paired
// user, calls the one configured loopback runtime, and returns editable proposals. No filesystem, shell or agent access.
//
//   node connector/cli.ts pair <one-time code>   exchange the code from the GUI for a device token (kept in the OS keychain)
//   node connector/cli.ts run [--once]           poll for jobs (--once: claim at most one job, then exit)
//   node connector/cli.ts forget                 remove the local token (revoke the device in the GUI to end it server-side)
//
// Configuration: $CYBEROS_CONNECTOR_CONFIG or ~/.config/cyberos-connector/config.json (see config.ts). Node 22.18+ (type stripping).
import { configPath, loadConfig } from "./config.ts";
import { platformStore } from "./credentials.ts";
import { DeviceRefused, serverClient } from "./server.ts";
import { pollLoop, runJob } from "./worker.ts";

async function main(argv: string[]): Promise<number> {
  const [cmd, arg] = argv;
  const cfg = loadConfig();
  const store = platformStore();
  const server = serverClient(cfg.server, () => store.get(cfg.server));
  const log = (m: string) => console.log(`[connector] ${m}`);
  if (cmd === "pair") {
    if (!arg) { console.error("usage: pair <one-time code>"); return 2; }
    const r = await server.pair(arg.trim().toUpperCase(), cfg.deviceName);
    await store.set(cfg.server, r.device_token);      // never printed
    log(`paired device ${r.device_id} with ${cfg.server}; token stored in the protected store`);
    return 0;
  }
  if (cmd === "forget") { await store.remove(cfg.server); log("local device token removed; revoke the device in the GUI as well"); return 0; }
  if (cmd === "run") {
    const deps = { server, runtime: cfg.runtime, fetchFn: fetch, log };
    log(`serving ${cfg.runtime.kind} model ${cfg.runtime.model} at ${cfg.runtime.origin} for ${cfg.server} (config ${configPath()})`);
    if (argv.includes("--once")) {
      const c = await server.claim();
      if (c.status !== "claimed") { log(`no job (${c.status})`); return 0; }
      const o = await runJob(c, deps); log(JSON.stringify(o)); return o.kind === "stored" ? 0 : 1;
    }
    let stopping = false; process.on("SIGINT", () => { stopping = true; });
    await pollLoop({ ...deps, stop: () => stopping });
    return 0;
  }
  console.error("usage: pair <code> | run [--once] | forget"); return 2;
}

main(process.argv.slice(2)).then((code) => process.exit(code), (e: unknown) => {
  console.error(`[connector] ${e instanceof DeviceRefused ? "device refused: " : ""}${(e as Error).message}`);
  process.exit(1);
});
