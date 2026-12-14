// Types for cli/mcp.mjs (T-CH01-04), so TypeScript tests can import it.
import type { Api } from "./lib.mjs";
export const PROTOCOL_VERSIONS: string[];
export const SERVER_INFO: { name: string; version: string };
/** What a result of this server holds (initialize, tools/list, tools/call). */
export type McpResult = { protocolVersion?: string; capabilities?: Record<string, unknown>; serverInfo?: { name: string; version: string };
  tools?: Array<{ name: string; title: string; description: string; inputSchema: unknown; annotations: { readOnlyHint: boolean } }>;
  content?: Array<{ type: "text"; text: string }>; structuredContent?: Record<string, unknown>; isError?: boolean };
export type JsonRpc = { jsonrpc: "2.0"; id: string | number | null; result?: McpResult; error?: { code: number; message: string } };
export function handleMessage(api: Api, msg: unknown): Promise<JsonRpc | null>;
export function serveStdio(api: Api, input?: NodeJS.ReadableStream, output?: { write(s: string): unknown }): Promise<void>;
