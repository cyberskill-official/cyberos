// Adapter registry — the catalog S controls (U-04): the adapters and adapter versions this build ships. Enabling one for a project
// is the approver's setting (adapter_configs), pinned to an adapter version; neither toolkit is required, and both are off by
// default (C-19, REQ-ADP-01/02). A newer shipped version is never applied automatically: a project moves to it only through a
// dry-run and an explicit migration (T-ADAPT01-04, REQ-ADP-06); a pinned version that is no longer shipped is unavailable, and
// projections stop while native work continues.
import { openspec } from "./openspec";
import { speckit } from "./speckit";
import type { AdapterName, ToolkitAdapter } from "./types";

/** Every shipped version of every adapter (adapter contract/implementation versions, REQ-ADP-06). */
export type VersionRegistry = Partial<Record<string, Record<string, ToolkitAdapter>>>;
export const ADAPTER_VERSIONS: VersionRegistry = {
  speckit: { [speckit.describe().adapterVersion]: speckit },
  openspec: { [openspec.describe().adapterVersion]: openspec },
};
/** The newest shipped version of each adapter — what a first enablement pins to. */
export const ADAPTERS: Record<AdapterName, ToolkitAdapter> = { speckit, openspec };
export const latestVersion = (reg: VersionRegistry, name: string): string | null => {
  const vs = Object.keys(reg[name] ?? {});
  return vs.length ? vs.sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).at(-1)! : null;
};
export const adapterAt = (reg: VersionRegistry, name: string, version: string | null | undefined): ToolkitAdapter | undefined =>
  version ? reg[name]?.[version] : undefined;
export const adapterFor = (name: string): ToolkitAdapter | undefined => (ADAPTERS as Record<string, ToolkitAdapter | undefined>)[name];
export type { AdapterName, ToolkitAdapter } from "./types";
