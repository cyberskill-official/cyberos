// The installer's refusal codes (answer Q4 of the lows-fix question set S1: from now on, each refusal that is added or changed
// gets a code, in the style of the application's codes). A refusal is `[installer:<code>]` and its sentences, then
// ` Detail: <what was read>` when there is more to say. The code names the state that refused. The sentences say what stays as
// it was and what to do. A refusal made before this answer keeps its words until a change touches it.
export const INSTALLER_REFUSALS = Object.freeze({
  // the archive and the command line (preflight.mjs, cli.mjs); sdd_release.py gets the same code names
  // for the first three in batch D1 (DEC-540 Q4)
  no_candidate_number: "The release.json file marks a candidate but gives no candidate_number.",
  bad_candidate_number: "The candidate_number in release.json is not an integer from 1 to 999999.",
  not_release_or_candidate: "The release.json file is neither a release nor a numbered candidate.",
  escaped_candidate_number: "The release.json file writes the candidate_number key in an escaped form. Write the key as plain text.",
  archive_too_large: "The archive exceeds its size bound.",
  target_not_release: "The --target value does not name the release in this archive. Name the release that you want to install.",
  // the recovery window of an upgrade (upgrade.mjs)
  other_window_open: "Another recovery window is open. The upgrade did not open its own window. The organization owner must end that window first.",
  window_not_own: "The open recovery window is not the window of this upgrade. The organization owner or another run opened it. The upgrade leaves it open.",
  window_not_cleared: "The database did not end this upgrade's recovery window.",
  // the load of a backup (restore-export.mjs, upgrade.mjs)
  replica_role_refused: "The restore stopped before it wrote anything. The database role of SDD_DATABASE_URL may not set session_replication_role. The load of a backup needs this setting. Use the project's postgres role.",
  sign_in_tables_refused: "The restore stopped before it wrote anything. The database role of SDD_DATABASE_URL may not change auth.users and auth.identities. The restore needs this right to make the sign-in accounts. Use the project's postgres role.",
  foreign_key_broken: "Some loaded rows name rows that the backup does not hold. The restore rolled everything back.",
});

/** The text of a refusal: `[installer:<code>] <sentence>`, with ` Detail: <detail>` when a detail is given. */
export function refusal(code, detail) {
  if (!Object.hasOwn(INSTALLER_REFUSALS, code)) throw new TypeError(`unknown installer refusal code ${code}`);
  return `[installer:${code}] ${INSTALLER_REFUSALS[code]}${detail ? ` Detail: ${detail}` : ""}`;
}
