// Types for scripts/privilege-catalog.mjs (the scripts' reader of tests/privilege-catalog.ts).
import type { CatalogEntry } from "../tests/privilege-catalog";

export declare const CATALOG_FILE: string;
export declare function loadPrivilegeCatalog(file?: string): Promise<CatalogEntry[]>;
export declare function executableBy(catalog: readonly CatalogEntry[], role: "anon" | "authenticated"): Set<string>;
export declare const EXECUTABLE_FUNCTIONS_SQL: string;
export type ExecutableFunction = { object: string; name: string; args: string; anon: boolean; authenticated: boolean; is_trigger: boolean };
export declare function undeclaredExecutors(row: ExecutableFunction, catalog: readonly CatalogEntry[]): Array<"anon" | "authenticated">;
