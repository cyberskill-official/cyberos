// Adapter registry — the catalog S controls (U-04): the adapters this build ships. Enabling one for a project is the approver's
// setting (adapter_configs); neither toolkit is required, and both are off by default (C-19, REQ-ADP-01/02).
import { speckit } from "./speckit";
import type { AdapterName, ToolkitAdapter } from "./types";
export const ADAPTERS: Partial<Record<AdapterName, ToolkitAdapter>> = { speckit };
export const adapterFor = (name: string): ToolkitAdapter | undefined => (ADAPTERS as Record<string, ToolkitAdapter | undefined>)[name];
export type { AdapterName, ToolkitAdapter } from "./types";
