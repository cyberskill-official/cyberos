// The entitlement, declared once (spec §29 REQ-ENT-01 to REQ-ENT-06, AC-90; ADR-018 points 2 to 5a; plan §27; DEC-248 clause 1;
// T-ENT01-01). The database decides it in one place, entitlement_state (migration entitlement), and module_status folds it into a
// module's state with the lapse derivation; the route guard (app/src/app/api/_lib.ts), the record-kind trigger and
// set_module_state refuse a module that is not entitled with the code declared here, which no GOD act sets aside.
// tests/entitlement_switch.test.ts checks the states, the reasons and the codes against the database.
import { moduleLabel, type ModuleEntry } from "./modules";

/** A module's entitlement (ADR-018 point 2), as entitlement_state answers it: `entitled`, or the reason it is not. */
export const ENTITLEMENT_STATES = ["entitled", "not_named", "ended", "missing", "invalid"] as const;
export type EntitlementState = (typeof ENTITLEMENT_STATES)[number];
export type EntitlementReason = Exclude<EntitlementState, "entitled">;
export const isEntitlementState = (v: unknown): v is EntitlementState =>
  typeof v === "string" && (ENTITLEMENT_STATES as readonly string[]).includes(v);

/** Each reason in words, as the database writes it after the refusal's code (migration entitlement, entitlement_refuse). */
export const ENTITLEMENT_REASON_TEXT = {
  not_named: "the entitlement file does not name it",
  ended: "its entitlement ended",
  missing: "no entitlement file is installed",
  invalid: "the entitlement file does not verify on this installation",
} as const satisfies Record<EntitlementReason, string>;

/** The refusal's code (REQ-ENT-04; ADR-018 point 5): `[entitlement:entitlement_missing]`, never the module-off code. The message
 *  names the module and the reason in its detail, `Detail: module <id>, reason <reason>`; the answer carries the reason
 *  `entitlement:entitlement_missing` (REQ-UI-02) with the module and the entitlement's state. */
export const ENTITLEMENT_CODE = "entitlement_missing";
/** The code as a GOD act would name it; god_never_set_aside() lists it, so no act sets it aside (REQ-GOD-05). */
export const ENTITLEMENT_RULE_CODE = `entitlement:${ENTITLEMENT_CODE}` as const;
const DETAIL = (id: string, reason: EntitlementReason) => `Detail: module ${id}, reason ${reason}`;
/** The database's text after the code, as entitlement_refuse raises it. */
export const entitlementDbSentence = (reason: EntitlementReason, id: string) =>
  `This module is not entitled on this installation: ${ENTITLEMENT_REASON_TEXT[reason]}. ${DETAIL(id, reason)}`;
/** The statement a person reads: the module, why it is not entitled, and who clears it. */
export const entitlementStatement = (m: Pick<ModuleEntry, "name" | "fullName">, reason: EntitlementReason) =>
  `${moduleLabel(m)} is not entitled on this installation: ${ENTITLEMENT_REASON_TEXT[reason]}. The operator installs an entitlement file that names it; then the organization owner switches it on, on the Organization screen's Modules tab.`;
/** The code and the detail that a screen shows beside that statement. */
export const entitlementDetail = (id: string, reason: EntitlementReason) => `[${ENTITLEMENT_RULE_CODE}] ${DETAIL(id, reason)}`;
/** A refusal of a module that is not entitled, as the route words it: the code first, the statement, then the detail. */
export const entitlementMessage = (m: Pick<ModuleEntry, "id" | "name" | "fullName">, reason: EntitlementReason) =>
  `[${ENTITLEMENT_RULE_CODE}] ${entitlementStatement(m, reason)} ${DETAIL(m.id, reason)}`;
/** The module and the reason a refusal names (the code first in a message, the detail after), or null. */
export function entitlementIn(message: string | undefined): { module: string; reason: EntitlementReason } | null {
  const text = message ?? "";
  if (!text.startsWith(`[${ENTITLEMENT_RULE_CODE}]`)) return null;
  const m = /Detail: module ([a-z][a-z_]*), reason ([a-z_]+)$/.exec(text);
  return m && isEntitlementState(m[2]) && m[2] !== "entitled" ? { module: m[1], reason: m[2] } : null;
}

/** The refusals of installing a file (REQ-ENT-03; ADR-018 point 3). The database raises the first five `[entitlement:<code>]`
 *  (install_entitlement and the append-only triggers); application code answers the last three before any store
 *  (app/src/security/entitlement.ts). Each is a sentence the operator reads. */
export const ENTITLEMENT_INSTALL_CODES = {
  append_only: "The installation id, the release's entitlement key and the accepted entitlement files are kept as written, also not by a GOD act.",
  no_installation: "This installation has no installation id yet.",
  wrong_installation: "The entitlement file names another installation id.",
  key_not_current: "The entitlement file was not verified with the key this release holds.",
  serial_not_newer: "The entitlement file's serial is not newer than the installed file's.",
  file_malformed: "The entitlement file is not in the form this release reads.",
  signature_invalid: "The entitlement file's signature does not verify with the key this release holds.",
  no_signer: "This release holds no entitlement key yet, so it accepts no entitlement file.",
} as const;
export type EntitlementInstallCode = keyof typeof ENTITLEMENT_INSTALL_CODES;
export const isEntitlementInstallCode = (v: unknown): v is EntitlementInstallCode =>
  typeof v === "string" && Object.hasOwn(ENTITLEMENT_INSTALL_CODES, v);
/** The install codes the database raises; the others are application code's only. */
export const ENTITLEMENT_DB_INSTALL_CODES = ["append_only", "file_malformed", "no_installation", "wrong_installation", "key_not_current",
  "serial_not_newer"] as const satisfies readonly EntitlementInstallCode[];

/** Every entitlement code the database raises, as god_never_set_aside() lists it (REQ-ENT-04, REQ-GOD-05): the entitlement is
 *  the vendor's licence term and not one of the installation's rules, so no GOD act sets any of them aside. */
export const ENTITLEMENT_NEVER_SET_ASIDE = [ENTITLEMENT_RULE_CODE,
  ...ENTITLEMENT_DB_INSTALL_CODES.map((c) => `entitlement:${c}` as const)] as const;

/** Where an accepted file came from (entitlement_files.source): the operator's installer or the daily fetch (ADR-018 points 3, 6). */
export const ENTITLEMENT_SOURCES = ["installer", "fetch"] as const;
export type EntitlementSource = (typeof ENTITLEMENT_SOURCES)[number];
