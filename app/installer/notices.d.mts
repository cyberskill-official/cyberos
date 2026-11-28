// Types for installer/notices.mjs (T-DAY01-06), so TypeScript tests can import it.
export type MailValues = { host: string; port: string | number; user: string; password: string; from: string };
export type DigestParams = { N: number; r: number; p: number; keylen: number };
export declare const NOTICES_USAGE: string;
export declare const NOTICE_FIELDS: string[];
export declare const DIGEST_PARAMS: Readonly<DigestParams>;
export declare const canonicalMail: (v: MailValues) => string;
export declare const mailDigest: (v: MailValues, saltHex: string, params?: DigestParams) => string;
export declare const mailValuesOf: (values: Record<string, string>) => MailValues | null;
export declare function mailStatusText(s: { verified_at: string | null; state: string | null; state_at: string | null } | null | undefined): string;
export declare function parseNoticesArgs(argv: string[]): { command: "verify"; to: string; config?: string } | null;
export declare class NoticesError extends Error {}
export declare function noticesMain(argv: string[], deps: Record<string, unknown>): Promise<number>;
