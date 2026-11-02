// Types for installer/pg-connect.mjs (the one Postgres connection helper, T-SEC01-03), so TypeScript tests can import it.
import type { Client, ClientConfig, Pool, PoolConfig } from "pg";
export declare const DEFAULT_CA_FILE: string;
export declare const CONNECT_TIMEOUT_MS: number;
export declare class InsecureConnectionError extends Error {}
export declare function isLocalHost(host: string): boolean;
export type HelperOptions = Omit<PoolConfig, "connectionString"> & { ca?: string; caFile?: string };
export declare function pgConfig(url: string, opts?: HelperOptions): PoolConfig & ClientConfig;
export declare function connectClient(url: string, opts?: HelperOptions): Client;
export declare function connectPool(url: string, opts?: HelperOptions): Pool;
