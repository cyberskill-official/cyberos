// Toolkit adapter contract (architecture §6, T-PLAN01-05; spec v0.3 §9 REQ-ADP-03; ADR-002). An adapter is a versioned, isolated
// projection of one identified native revision. It has no authority: it cannot write approval state, install agents, execute
// application code, merge or deploy, and it never parses toolkit output back into CyberOS (parseProposal is excluded initially).
import { createHash } from "node:crypto";

import type { ToolkitAdapter as AdapterName } from "@/domain/valueSets";
export type { AdapterName };
export type ProjectedFile = { path: string; content: string; sha256: string; bytes: number };
/** native stable id → projected id/location (e.g. AC-15 → SC-002 in specs/001-x/spec.md). */
export type IdMapEntry = { native: string; kind: "criterion" | "task" | "policy" | "adr" | "specification" | "plan" | "capability" | "removed"; projected: string; file: string };
/** Something the toolkit format cannot carry faithfully. `value` keeps the native payload so nothing is silently dropped. */
export type Loss = { field: string; reason: string; preservedIn: string; value?: unknown };
/** A toolkit section the native revision has no content for: left empty with a marker, never invented. */
export type Gap = { file: string; section: string; reason: string };
export type LossReport = { losses: Loss[]; gaps: Gap[] };
export type Diagnostic = { severity: "error" | "warning" | "info"; code: string; file?: string; message: string };
export type Diagnostics = Diagnostic[];
export type RevisionInput = {
  revisionId: string; rev: number; contentSha256: string; createdAt: string; status: string;
  packageId: string; packageTitle: string; packageOrdinal: number; projectName: string; content: Record<string, unknown>;
  /** The revision this one replaces (the base a delta format such as OpenSpec is computed against); null for a first revision. */
  predecessor?: { revisionId: string; rev: number; contentSha256: string; content: Record<string, unknown> } | null;
};
export type ProjectOptions = { configGeneration: number };
export type Projection = { adapter: AdapterName; adapterVersion: string; templateDigest: string; namespace: string; files: ProjectedFile[];
  mapping: IdMapEntry[]; loss: LossReport; sourceSha256: string; configGeneration: number };
export type ExternalToolConfig = { toolkit?: string; version?: string; commit?: string; templateDigest?: string; formats?: string[] };
export type ProbeResult = { compatible: boolean; declaredVersion: string; supportedRange: string; reasons: string[] };

export interface ToolkitAdapter {
  describe(): { name: AdapterName; adapterVersion: string; supports: string[]; pins: { toolkit: string; templateDigest: string } };
  probe(declared: ExternalToolConfig): ProbeResult;
  project(revision: RevisionInput, opts: ProjectOptions): Projection;
  validateProjection(p: Projection, revision: RevisionInput): Diagnostics;
}

export const sha256 = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");
export const file = (path: string, content: string): ProjectedFile => ({ path, content, sha256: sha256(content), bytes: Buffer.byteLength(content, "utf8") });
/** Digest of a pinned template set: sha256 over sorted "path␀sha256␊" lines. */
export const templateSetDigest = (files: Record<string, string>) =>
  sha256(Object.keys(files).sort().map((k) => `${k}\u0000${files[k]}\n`).join(""));
