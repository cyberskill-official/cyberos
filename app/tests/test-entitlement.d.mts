// Types for tests/test-entitlement.mjs, so TypeScript tests can import it.
export const TEST_INSTALLATION: string;
export const TEST_SIGNER_FINGERPRINT: string;
export function testEntitlementBody(a: { serial: number; modules?: string[]; notAfter?: string; installationId?: string }): {
  format: "cyberos-entitlement/1"; installation_id: string; modules: string[]; not_after: string; serial: number; issued_at: string; signature: string };
export function installTestEntitlement(db: { query(sql: string, params?: unknown[]): Promise<{ rows: unknown[] }> }): Promise<void>;
