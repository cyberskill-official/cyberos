// Types for installer/signature.mjs (T-DIST01-04), so TypeScript tests can import it.
export declare const NAMESPACE: string;
export declare const PINNED_SIGNER_FILE: URL;
export declare class SignatureError extends Error {}
export declare function parseSigner(line: string): Buffer;
export declare function pinnedSigner(file?: URL | string): string;
export declare function verifySshsig(message: Uint8Array, armored: Uint8Array | string, signer: string, namespace?: string): void;
