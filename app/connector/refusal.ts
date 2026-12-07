// The former words of a coded refusal and the failure reason of a refused result. The workstation's connector (worker.ts) and the
// app's routes (app/api/_lib.ts, domain/providers) share them. The file imports nothing, so a route that reads it loads no part of
// the connector (review of 5205f72f7, L-3). It sits in connector/,
// whose package.json declares ES modules: under src/, `node connector/cli.ts` would warn on every run that the module type is not
// declared (review of 7977ca3a9, L-4).
/** The former words of a refusal. Since migration 0156 (T-GOD02-04c) the server's message starts with its code and declared
 *  sentence. A rule's former words follow `Detail: `. A fact's (sdd:input_shape, sdd:record_missing) follow the sentence's `: `.
 *  A message with no code is returned as it is, so an older server is read as before. */
export function refusalWords(message: string): string {
  if (!/^\[[a-zC0-9:_-]+\] /.test(message)) return message;
  const d = message.indexOf(" Detail: ");
  if (d >= 0) return message.slice(d + " Detail: ".length);
  const c = message.indexOf(": ");
  return c >= 0 ? message.slice(c + 2) : message;
}

/** The failure reason for a 422 that is connector_result's own refusal of the output (0033 raise messages, without their
 *  ERR_UNPROCESSABLE prefix) or check_result_assurance's refusal of its observed assurance (0031, 0034: no assurance, an unknown
 *  tier, a tier below the job's, T0, a lapsed attestation; REC-AUDIT-005 db-discovery-ai-2#6), or null for any other 422. */
export function resultRefusal(text: string): "invalid_output" | "tool_call_output" | "assurance_unmet" | null {
  const message = refusalWords(text);
  if (message.startsWith("tool-call outputs are rejected")) return "tool_call_output";
  if (/^(invalid_output: |unknown result field |proposal must be an object$|result must be an object$)/.test(message)) return "invalid_output";
  if (/^(result carries no observed assurance$|unknown or reserved assurance tier$|assurance |attestation lapsed )/.test(message)) return "assurance_unmet";
  return null;
}
