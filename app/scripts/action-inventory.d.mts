// Types of scripts/action-inventory.mjs for the tests that import it (T-UX01-02).
export function inventory(app?: string, options?: { sites?: boolean }): string[];
export function difference(before: string[], after: string[]): { removed: string[]; added: string[] };
