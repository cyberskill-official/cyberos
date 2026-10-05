// Connector configuration (privileged, local): the SDD server, the one runtime this workstation serves and its model, the device
// name. Read from a file the workstation owner controls — $CYBEROS_CONNECTOR_CONFIG or ~/.config/cyberos-connector/config.json —
// never from a job (spec REQ-AI-04). Holds no secret: the device token lives in the protected store (credentials.ts).
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { runtimeOrigin, serverOrigin } from "./endpoint.ts";
import type { RuntimeConfig } from "./runtime.ts";

export type ConnectorConfig = { server: string; deviceName: string; runtime: RuntimeConfig };

export const configPath = (env: NodeJS.ProcessEnv = process.env) => env.CYBEROS_CONNECTOR_CONFIG || join(homedir(), ".config", "cyberos-connector", "config.json");

export function parseConfig(raw: unknown): ConnectorConfig {
  const c = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const rt = (c.runtime && typeof c.runtime === "object" ? c.runtime : {}) as Record<string, unknown>;
  if (rt.kind !== "lmstudio" && rt.kind !== "ollama") throw new Error("runtime.kind must be lmstudio or ollama");
  if (typeof rt.model !== "string" || !rt.model.trim()) throw new Error("runtime.model is required");
  if (typeof c.server !== "string") throw new Error("server is required");
  const deviceName = typeof c.deviceName === "string" && c.deviceName.trim() ? c.deviceName.trim().slice(0, 100) : "workstation";
  const fallback = rt.kind === "lmstudio" ? "http://127.0.0.1:1234" : "http://127.0.0.1:11434";
  // num_ctx sent to Ollama (its 4096 default is too small; plan §4.6); capped by the model's own context length.
  if (rt.contextLength !== undefined && !(Number.isInteger(rt.contextLength) && Number(rt.contextLength) >= 512 && Number(rt.contextLength) <= 262144)) throw new Error("runtime.contextLength must be an integer 512–262144");
  return { server: serverOrigin(c.server), deviceName, runtime: { kind: rt.kind, model: rt.model.trim(), origin: runtimeOrigin(typeof rt.endpoint === "string" ? rt.endpoint : fallback),
    ...(rt.contextLength !== undefined ? { contextLength: Number(rt.contextLength) } : {}) } };
}

export const loadConfig = (path = configPath()) => parseConfig(JSON.parse(readFileSync(path, "utf8")));
