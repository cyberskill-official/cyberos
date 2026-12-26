#!/usr/bin/env node
// The CyberOS CLI (T-CH01-04; spec §27 REQ-CH-02, REQ-CH-03; ADR-017 point 5) and its runner (T-RUN01-03; spec REQ-RUN-08). See USAGE. Exit codes: 0 done, 1 refused or
// failed, 2 usage. The credential is never printed.
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { apiClient, callTool, CliError, listTools, login, logout, platformKeychain, readSettings, refusalText } from "./lib.mjs";
import { serveStdio } from "./mcp.mjs";
import { runRunner } from "./runner.mjs";

export const USAGE = `Usage:
  cyberos login <installation address> [--device NAME]   pair this device: approve in your browser. The CLI holds one
                                                         installation at a time: a login to another one revokes the
                                                         credential for the first one
  cyberos logout                                         revoke this device's credential and remove it
  cyberos tools                                          list the tools open to you now
  cyberos call <tool> [JSON input]                       call a tool; its answer is printed as JSON
  cyberos mcp                                            serve local MCP over stdio
  cyberos runner --config <file> [--once]                run the runner of an agent account (runner.mjs): one tick a minute,
                                                         or one tick with --once. CYBEROS_AGENT_CREDENTIAL holds the agent
                                                         account's credential, CYBEROS_CODE_HOST_TOKEN the code-host token
Exit codes: 0 done, 1 refused or failed (the text holds the code of the refusal), 2 not a command of this list
`;

/** Runs the CLI with the arguments; returns the exit code. `io` replaces the world in tests. */
export async function main(argv, io = {}) {
  const out = io.stdout ?? process.stdout, err = io.stderr ?? process.stderr;
  const say = (s) => out.write(`${s}\n`);
  const fetchImpl = io.fetch ?? globalThis.fetch;
  const [cmd, ...rest] = argv;
  const config = cmd === "runner" ? rest[rest.indexOf("--config") + 1] : undefined;
  const known = (cmd === "login" && rest[0]) || ["logout", "tools", "mcp"].includes(cmd) || (cmd === "call" && rest[0])
    || (cmd === "runner" && rest.includes("--config") && config && !config.startsWith("--"));
  if (!known) { err.write(USAGE); return 2; }
  try {
    // the runner holds the agent account's credential from its environment, not a person's paired credential: no keychain
    if (cmd === "runner") { await runRunner({ configPath: config, once: rest.includes("--once"), env: io.env ?? process.env, fetchImpl, say }); return 0; }
    // the keychain is made inside the try, for a command that needs it: a platform with none gets [cli:keychain_unavailable]
    const keychain = io.keychain ?? platformKeychain(io.platform);
    if (cmd === "login" && rest[0]) {
      const d = rest.indexOf("--device");
      await login({ installation: rest[0], device: d >= 0 && rest[d + 1] ? rest[d + 1] : undefined, keychain, fetchImpl, say, open: io.open, waitMs: io.waitMs, settingsFile: io.settingsFile });
      return 0;
    }
    if (cmd === "logout") { await logout({ keychain, fetchImpl, say, settings: readSettings(io.settingsFile), settingsFile: io.settingsFile }); return 0; }
    const api = () => apiClient({ keychain, fetchImpl, settings: readSettings(io.settingsFile) });
    if (cmd === "tools") {
      for (const t of await listTools(await api())) say(`${t.name}\t${t.kind}\t${t.method} ${t.route}\t${t.summary}`);
      return 0;
    }
    if (cmd === "call" && rest[0]) {
      let input = {};
      if (rest[1] !== undefined) { try { input = JSON.parse(rest[1]); } catch { throw new CliError("bad_input", "The input is not JSON."); } }
      const client = await api(), r = await callTool(client, rest[0], input);
      if (r.ok) { say(JSON.stringify(r.data, null, 2)); return 0; }
      err.write(`The installation refused the call (HTTP ${r.status}): ${refusalText(r, client.installation)}\n`);
      return 1;
    }
    if (cmd === "mcp") { await serveStdio(await api(), io.stdin, out); return 0; }
    err.write(USAGE);
    return 2;
  } catch (e) {
    err.write(`${e instanceof CliError ? e.message : `The CLI failed: ${e instanceof Error ? e.message : String(e)}`}\n`);
    return 1;
  }
}

/** Whether this file is the program that runs: `npm install --global` starts it through a link, so both sides are real paths. */
const started = () => { try { return realpathSync(process.argv[1] ?? "") === realpathSync(fileURLToPath(import.meta.url)); } catch { return false; } };
if (started()) process.exitCode = await main(process.argv.slice(2));
