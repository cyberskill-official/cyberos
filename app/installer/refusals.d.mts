// Types for installer/refusals.mjs (the installer's refusal codes), so TypeScript tests can import it.
export declare const INSTALLER_REFUSALS: Readonly<Record<"window_not_own" | "replica_role_refused" | "foreign_key_broken", string>>;
export type InstallerRefusal = keyof typeof INSTALLER_REFUSALS;
export declare function refusal(code: InstallerRefusal, detail?: string): string;
