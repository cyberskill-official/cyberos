// The code of the session-only rule for a GOD act in a test of another subject (REQ-CH-06, revision v0.47). An act with the effect of an act
// of the rule must name channel:approval_needs_session. A test that is not about the rule asks the database, so each such act names the
// code and each other act does not. tests/v047_corrections.test.ts tests the refusal without the code.
export const SESSION_CODE = "channel:approval_needs_session";
const BY_EFFECT = ["god_change", "god_delete", "add_member", "remove_member", "revoke_attestation"];

export async function withSessionCode(q: (sql: string, p: unknown[]) => Promise<Record<string, unknown>[]>, op: string, codes: readonly string[], kind: string, id: string,
  args: object, holder: string): Promise<string[]> {
  if (!BY_EFFECT.includes(op) || codes.includes(SESSION_CODE)) return [...codes];
  const [{ r }] = await q(`select god_act_has_rule_effect($1, $2, $3, $4::jsonb, $5) as r`, [op, kind, id, JSON.stringify(args), holder]);
  return r === true ? [...codes, SESSION_CODE] : [...codes];
}
