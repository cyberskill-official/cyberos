// Types for installer/cli.mjs (T-DIST01-04), so TypeScript tests can import it.
import type { Connect, DbClient, Field } from "./config.mjs";
import type { Migration, ToolRun } from "./preflight.mjs";
export type Io = {
  env?: Record<string, string | undefined>;
  stdout?: { write(s: string): unknown };
  stderr?: { write(s: string): unknown };
  run?: ToolRun;
  runCli?: import("./apply.mjs").CliRun;
  loadPgConnect?: () => Promise<unknown>;
  runVercel?: import("./apply.mjs").CliRun;
  fetch?: typeof fetch;
  connect?: Connect;
  ask?: ((field: Field) => Promise<string | undefined>) | null;
  signer?: string;
  /** In place of installer/signer.pub (tests): the file pinnedSigner reads when `signer` is not given. */
  signerFile?: string;
  /** In place of the release's entitlement key, installer/entitlement-signer.pub (tests): the key line, or null for none. */
  entitlementSigner?: string | null;
  nodeVersion?: string;
  /** Tests only (notices verify): the SMTP sink's port and its CA, added to the trusted roots; certificate verification stays on. */
  smtp?: { port?: number; ca?: string };
  /** Tests only: in place of the wait between two reads of what production serves after a deploy (deploy.mjs REREAD_MS). */
  wait?: (ms: number) => Promise<void>;
  /** Tests only (restore): the store the GOD record's confirm step writes to, in place of BLOB_READ_WRITE_TOKEN's; null for none. */
  godStore?: import("./god-anchor.mjs").WritableStore | null;
};
export declare const cliResult: (r: import("node:child_process").SpawnSyncReturns<string>) => import("./apply.mjs").CliResult;
export declare function readAppliedMigrations(client: DbClient): Promise<Migration[]>;
export declare function main(argv: string[], io?: Io): Promise<number>;
export declare const OWNER_RECOVERY_REFUSALS: Record<string, string>;
export declare function parseArgs(argv: string[]): Record<string, string> | null;
