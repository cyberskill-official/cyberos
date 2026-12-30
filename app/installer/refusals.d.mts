// Types for installer/refusals.mjs (the installer's refusal codes), so TypeScript tests can import it.
export declare const INSTALLER_REFUSALS: Readonly<Record<
  "no_candidate_number" | "bad_candidate_number" | "not_release_or_candidate" | "escaped_candidate_number" | "archive_too_large" | "target_not_release" |
  "other_window_open" | "window_not_own" | "window_not_cleared" | "replica_role_refused" | "sign_in_tables_refused" | "foreign_key_broken", string>>;
export type InstallerRefusal = keyof typeof INSTALLER_REFUSALS;
export declare function refusal(code: InstallerRefusal, detail?: string): string;
