// Types for installer/report.mjs (T-DIST01-05), so TypeScript tests can import it.
import type { Step } from "./apply.mjs";
import type { Manifest } from "./preflight.mjs";
import type { Check } from "./verify.mjs";
export declare const REPORT_FORMAT: string;
export declare class ReportError extends Error {}
export declare function configDigest(values: Record<string, string>): string;
export declare function secretFindings(text: string, secrets?: Record<string, string | undefined>): string[];
export type Report = {
  format: string; mode: string; outcome: string; operator: string; started_at: string; finished_at: string;
  release: { version: string; candidate: boolean; candidate_number?: number; commit?: string; schema_version?: string; archive_sha256: string };
  schema_version: string; configuration_digest: string; configuration: string[];
  files: { path: string; sha256: string; size: number }[]; steps: Step[]; checks: Check[];
};
export declare function buildReport(args: {
  mode: string; outcome: string; operator: string; startedAt: string; finishedAt: string; manifest: Manifest & { commit?: string };
  archiveSha256: string; schemaVersion: string; values: Record<string, string>; steps: Step[]; checks: Check[];
}): Report;
export declare function writeReport(path: string, report: object, secrets?: Record<string, string | undefined>): string;
