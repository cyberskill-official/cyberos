// Types for scripts/privilege-catalog.mjs (the scripts' reader of supabase/privilege-catalog.ts).
import type { CatalogEntry } from "../supabase/privilege-catalog";

export declare const CATALOG_FILE: string;
export declare function loadPrivilegeCatalog(file?: string): Promise<CatalogEntry[]>;
/** Why the catalog's source is not data only (an import, a call that is not `.map` or `.flatMap`, a runtime name), or null. */
export declare function catalogStandaloneProblem(source: string): string | null;
export declare function executableBy(catalog: readonly CatalogEntry[], role: "anon" | "authenticated"): Set<string>;
export declare const EXECUTABLE_FUNCTIONS_SQL: string;
export type ExecutableFunction = { object: string; name: string; args: string; anon: boolean; authenticated: boolean; is_trigger: boolean };
export declare function undeclaredExecutors(row: ExecutableFunction, catalog: readonly CatalogEntry[]): Array<"anon" | "authenticated">;

type Queryable = { query(sql: string, params?: unknown[]): Promise<{ rows: unknown[] }> };
export declare const SERVICE_ROLE_FORBIDDEN_TABLE_PRIVILEGES: readonly ["MAINTAIN", "REFERENCES", "TRIGGER", "TRUNCATE"];
export declare const TABLE_PRIVILEGES: readonly string[];
export declare const SERVICE_ROLE_DECLARABLE_TABLE_PRIVILEGES: readonly string[];
export declare const PLATFORM_DEFAULT_OWNER: "supabase_admin";
export declare function serviceRoleForbiddenKnown(db: Queryable): Promise<string[]>;
export type ForbiddenTableGrant = { object: string; privilege: string };
export declare function serviceRoleForbiddenTableGrants(db: Queryable): Promise<ForbiddenTableGrant[]>;
export type ForbiddenMemberHold = { role: string; object: string; privilege: string; owner: boolean };
export declare function serviceRoleForbiddenMemberHolds(db: Queryable): Promise<ForbiddenMemberHold[]>;
export type ForbiddenDefault = { owner: string; scope: "public" | "*"; privilege: string; platform: boolean };
export declare function serviceRoleForbiddenDefaults(db: Queryable): Promise<ForbiddenDefault[]>;
