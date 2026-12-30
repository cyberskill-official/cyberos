// Types for scripts/entitlement-signer.mjs (the entitlement issuer's public key in the release).
export declare function signerMigration(line: string, release: string): string;
export declare function setSigner(o: { key: string; fingerprint: string; release: string; replace?: boolean }, app?: string): { line: string; fingerprint: string; migration: string };
