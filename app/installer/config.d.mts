// Types for installer/config.mjs (T-DIST01-04), so TypeScript tests can import it.
export type Problem = { variable: string; reason: string };
export type Field = { name: string; expect: string; secret?: boolean; optional?: boolean; untrimmed?: boolean; check: (value: string, all: Record<string, string>) => string | null };
export type DbClient = { connect(): Promise<unknown>; query(sql: string): Promise<{ rows: Record<string, unknown>[] }>; end(): Promise<unknown> };
export type Connect = (url: string, opts: { ca: string; connectionTimeoutMillis?: number }) => DbClient | Promise<DbClient>;
export declare class ConfigError extends Error { problems: Problem[] }
export declare const FIELDS: Field[];
export declare const OPTIONAL_GROUP: string[];
export declare const FEED_GROUP: string[];
export declare function parseConfigFile(text: string): Record<string, string>;
export declare function readConfigFile(path: string, platform?: string): Record<string, string>;
export declare function loadConfig(args?: { file?: Record<string, string>; env?: Record<string, string | undefined>; ask?: (field: Field) => Promise<string | undefined> }): Promise<Record<string, string>>;
export declare function secretValues(values: Record<string, string>): string[];
export declare function verifyConfig(values: Record<string, string>, io: { fetch: typeof fetch; connect: Connect; timeoutMs?: number }): Promise<void>;
export declare const keyHeaders: (key: string) => Record<string, string>;
export declare const KEK_CURRENT: string;
export declare const KEK_VERSION: RegExp;
export declare const kekBytes: (raw: string) => Buffer | null;
export declare function configuredKeks(values: Record<string, string>): { current: number; keys: Map<number, Buffer> } | null;
export declare const RESERVED_DOMAINS: string[];
export declare const RESERVED_TOP_LEVEL: string[];
export declare const RESERVED_REASON: string;
export declare function isReservedName(host: string, options?: { localhost?: boolean }): boolean;
