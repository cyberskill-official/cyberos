// The installer's refusal codes (answer Q4 of the lows-fix question set S1: from now on, each refusal that is added or changed
// gets a code, in the style of the application's codes). A refusal reads `[installer:<code>] <sentence>`, then
// ` Detail: <what was read>` when there is more to say. The code names the state that refused; the sentence says what stays as
// it was and what to do. The refusals made before this answer keep their words until a change touches them.
export const INSTALLER_REFUSALS = Object.freeze({
  window_not_own: "The open recovery window is not this upgrade's: the organization owner or another run opened it, so the upgrade leaves it open.",
  replica_role_refused: "The database role of SDD_DATABASE_URL may not set session_replication_role, which the load of a backup needs, so the restore stops before it writes anything. Use the project's postgres role.",
  foreign_key_broken: "The loaded rows name rows that the backup does not hold, so the restore rolled everything back.",
});

/** The text of a refusal: `[installer:<code>] <sentence>`, with ` Detail: <detail>` when a detail is given. */
export function refusal(code, detail) {
  if (!Object.hasOwn(INSTALLER_REFUSALS, code)) throw new TypeError(`unknown installer refusal code ${code}`);
  return `[installer:${code}] ${INSTALLER_REFUSALS[code]}${detail ? ` Detail: ${detail}` : ""}`;
}
