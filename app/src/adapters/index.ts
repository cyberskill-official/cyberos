// Adapter registry — the catalog S controls (U-04): the adapters this build ships. Enabling one for a project is the approver's
// setting (adapter_configs); neither toolkit is required, and both are off by default (C-19, REQ-ADP-01/02).
import { openspec } from "./openspec";
import { speckit } from "./speckit";
import type { AdapterName, ToolkitAdapter } from "./types";
export const ADAPTERS: Record<AdapterName, ToolkitAdapter> = { speckit, openspec };
export const adapterFor = (name: string): ToolkitAdapter | undefined => (ADAPTERS as Record<string, ToolkitAdapter | undefined>)[name];
export type { AdapterName, ToolkitAdapter } from "./types";
